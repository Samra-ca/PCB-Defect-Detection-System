"""FastAPI server that serves the exact Stitch HTML frontend and exposes
the PCB detection pipeline as JSON endpoints.

Routes
------
    GET  /                  -> Home dashboard
    GET  /detect            -> Single-board inspection terminal
    GET  /batch             -> Batch ZIP inspection
    GET  /analytics         -> Analytics dashboard
    GET  /api/stats         -> Dashboard counters + recent logs
    POST /api/inspect       -> Run the detection pipeline on one image
    POST /api/batch         -> Run the detection pipeline on a ZIP of images
    GET  /api/analytics     -> Aggregates for the analytics dashboard
    /heatmaps/...           -> Static Grad-CAM heatmap images
    /uploads/...            -> Static uploaded input images
"""

import base64
import shutil
import sys
import time
import zipfile
from datetime import date, datetime
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

API_ROOT = Path(__file__).resolve().parent
BACKEND_ROOT = API_ROOT.parent
PROJECT_ROOT = BACKEND_ROOT.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from services.database import (
    delete_inspection,
    get_all_inspections,
    get_inspection_by_id,
    get_inspections_between,
    save_inspection,
)
from services.inference import detect_defect
from services.validation import validate_pcb

STATIC_DIR = PROJECT_ROOT / "frontend"
DIST_DIR = STATIC_DIR / "dist"
UPLOADS_DIR = BACKEND_ROOT / "static" / "uploads"
HEATMAPS_DIR = BACKEND_ROOT / "static" / "heatmaps"

ALLOWED_IMAGE_EXT = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp", ".webp"}

# Batch ZIP limits: cap the compressed upload and each decompressed image so a
# large or malicious ZIP cannot exhaust server memory.
MAX_BATCH_ZIP_BYTES = 200 * 1024 * 1024   # max compressed ZIP upload size
MAX_ENTRY_BYTES = 20 * 1024 * 1024        # max decompressed size per image
MAX_BATCH_FILES = 200                     # max images per ZIP

app = FastAPI(title="PCB Defect Detection API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
HEATMAPS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/heatmaps", StaticFiles(directory=HEATMAPS_DIR), name="heatmaps")
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")


def _read_bgr(upload: UploadFile) -> tuple[np.ndarray | None, bytes]:
    """Read an uploaded image file into a BGR array."""
    data = upload.file.read()
    arr = np.frombuffer(data, np.uint8)
    image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    return image, data


def _serialize_inspection(row) -> dict:
    heatmap_url = ""
    if row.heatmap_path and Path(row.heatmap_path).exists():
        heatmap_url = f"/heatmaps/{Path(row.heatmap_path).name}"
    return {
        "id": row.id,
        "timestamp": row.timestamp.isoformat(),
        "image_name": row.image_name,
        "defect_type": row.defect_type,
        "confidence": row.confidence,
        "repair_cost": row.repair_cost,
        "board_value": row.board_value,
        "status": row.status,
        "heatmap_url": heatmap_url,
        "original_url": row.original_url or "",
    }


def _save_upload(image_name: str, data: bytes) -> str:
    """Persist an uploaded input image and return its served URL."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(image_name).name
    dest = UPLOADS_DIR / f"{int(time.time())}_{safe_name}"
    dest.write_bytes(data)
    return f"/uploads/{dest.name}"


def _run_pipeline(image: np.ndarray, image_name: str, board_value: float, original_url: str = "") -> dict:
    """Run detect_defect + persist the result; return API-friendly dict."""
    result = detect_defect(image, board_value=board_value)
    if result.get("status") == "ERROR":
        raise HTTPException(
            status_code=500,
            detail=result.get("error", "Inference pipeline failed."),
        )
    row = save_inspection(
        image_name=image_name,
        defect_type=result["defect_type"],
        confidence=result["confidence"],
        repair_cost=result["repair_cost"],
        board_value=board_value,
        status=result["status"],
        heatmap_path=result.get("heatmap_path", ""),
        original_url=original_url,
    )
    payload = _serialize_inspection(row)
    payload["defect_label"] = (
        "NO DEFECT" if result["defect_type"] == "no_defect" else result["defect_type"]
    )
    return payload


# --------------------------------------------------------------------------- pages
def _serve_spa(route: str) -> FileResponse:
    """Serve the built React SPA (index.html) for any non-API route."""
    index = DIST_DIR / "index.html"
    if not index.exists():
        return FileResponse(STATIC_DIR / "index.html")
    return FileResponse(index)


# NOTE: the SPA catch-all route is registered at the END of this module so
# that all /api/*, /heatmaps and /uploads routes match first.


# ------------------------------------------------------------------------ stats
@app.get("/api/stats")
def api_stats() -> dict:
    rows = get_all_inspections()
    total = len(rows)
    ok = sum(1 for r in rows if r.status == "OK")
    repairable = sum(1 for r in rows if r.status == "REPAIRABLE")
    scrap = sum(1 for r in rows if r.status == "SCRAP")
    recent = []
    for r in rows[:6]:
        recent.append(
            {
                "image_name": r.image_name,
                "timestamp": r.timestamp.isoformat(),
                "status": r.status,
                "defect_type": r.defect_type,
            }
        )
    return {
        "total": total,
        "ok": ok,
        "repairable": repairable,
        "scrap": scrap,
        "ok_pct": round(100 * ok / total, 1) if total else 0.0,
        "recent": recent,
    }


# -------------------------------------------------------------------- history
@app.get("/api/inspections")
def api_inspections(
    limit: int = Query(200, ge=1, le=2000),
    status: str | None = Query(None),
    q: str | None = Query(None, description="Text match on image name, defect type, or id"),
    start: date | None = Query(None, alias="start"),
    end: date | None = Query(None, alias="end"),
) -> dict:
    """Return recent inspections (newest first), optionally filtered."""
    rows = get_all_inspections()
    if status:
        rows = [r for r in rows if r.status == status.upper()]
    if q:
        ql = q.strip().lower()
        rows = [
            r for r in rows
            if ql in r.image_name.lower()
            or ql in (r.defect_type or "").lower()
            or ql == str(r.id)
        ]
    if start:
        rows = [r for r in rows if r.timestamp.date() >= start]
    if end:
        rows = [r for r in rows if r.timestamp.date() <= end]
    rows = rows[:limit]
    items = []
    for r in rows:
        item = _serialize_inspection(r)
        item["defect_label"] = (
            "NO DEFECT" if r.defect_type == "no_defect" else r.defect_type
        )
        items.append(item)
    return {"total": len(items), "items": items}


def _delete_artifacts(row) -> None:
    """Remove the uploaded original and heatmap files for a row, if present."""
    if row.original_url and row.original_url.startswith("/uploads/"):
        (UPLOADS_DIR / Path(row.original_url).name).unlink(missing_ok=True)
    if row.heatmap_path and Path(row.heatmap_path).exists():
        Path(row.heatmap_path).unlink(missing_ok=True)


@app.delete("/api/inspections/{inspection_id}")
def api_delete_inspection(inspection_id: int) -> dict:
    """Delete an inspection and its saved image + heatmap files."""
    row = get_inspection_by_id(inspection_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"Inspection #{inspection_id} not found.")
    _delete_artifacts(row)
    deleted = delete_inspection(inspection_id)
    return {"deleted": deleted, "id": inspection_id}


# ----------------------------------------------------------------------- inspect
@app.post("/api/inspect")
def api_inspect(
    file: UploadFile = File(...),
    board_value: float = Form(100.0),
) -> dict:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXT:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}")
    image, data = _read_bgr(file)
    if image is None:
        raise HTTPException(status_code=400, detail="Could not decode the image.")
    is_pcb, reason, _ = validate_pcb(image)
    if not is_pcb:
        raise HTTPException(status_code=422, detail=reason)
    original_url = _save_upload(file.filename or "upload.png", data)
    payload = _run_pipeline(image, file.filename or "upload.png", board_value, original_url)
    return payload


# ------------------------------------------------------------------------- batch
def _read_limited_zip(upload: UploadFile) -> None:
    """Consume the upload to enforce a size cap, then rewind for ZipFile."""
    total = 0
    while True:
        chunk = upload.file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_BATCH_ZIP_BYTES:
            raise HTTPException(
                status_code=413,
                detail=(
                    f"ZIP file exceeds the {MAX_BATCH_ZIP_BYTES // (1024 * 1024)} MB "
                    "upload limit."
                ),
            )
    upload.file.seek(0)


def _read_entry_limited(zf: zipfile.ZipFile, name: str) -> bytes:
    """Read one ZIP entry, rejecting entries that decompress past the cap."""
    with zf.open(name) as fh:
        data = fh.read(MAX_ENTRY_BYTES + 1)
    if len(data) > MAX_ENTRY_BYTES:
        raise ValueError(
            f"{name} exceeds {MAX_ENTRY_BYTES // (1024 * 1024)} MB when decompressed."
        )
    return data


@app.post("/api/batch")
def api_batch(
    file: UploadFile = File(...),
    board_value: float = Form(100.0),
) -> dict:
    _read_limited_zip(file)
    try:
        zf = zipfile.ZipFile(file.file)
    except zipfile.BadZipFile as exc:
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid ZIP.") from exc

    names = [
        n
        for n in zf.namelist()
        if not n.startswith("__MACOSX") and Path(n).suffix.lower() in ALLOWED_IMAGE_EXT
    ]
    if not names:
        raise HTTPException(status_code=400, detail="No supported images found in the ZIP.")
    if len(names) > MAX_BATCH_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"ZIP contains {len(names)} images; maximum is {MAX_BATCH_FILES}.",
        )

    results: list[dict] = []
    errors: list[str] = []
    for i, name in enumerate(sorted(names)):
        try:
            data = _read_entry_limited(zf, name)
            arr = np.frombuffer(data, np.uint8)
            image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if image is None:
                raise ValueError("unreadable image")
            is_pcb, reason, _ = validate_pcb(image)
            if not is_pcb:
                raise ValueError(f"NOT A PCB: {reason}")
            original_url = _save_upload(Path(name).name, data)
            payload = _run_pipeline(image, Path(name).name, board_value, original_url)
            thumb = _thumbnail(image)
            payload["thumb"] = thumb
            payload["progress"] = round(100 * (i + 1) / len(names), 1)
            results.append(payload)
        except HTTPException as exc:
            errors.append({"name": name, "error": str(exc.detail)})
        except Exception as exc:  # noqa: BLE001
            errors.append({"name": name, "error": str(exc)})

    ok = sum(1 for r in results if r["status"] == "OK")
    repairable = sum(1 for r in results if r["status"] == "REPAIRABLE")
    scrap = sum(1 for r in results if r["status"] == "SCRAP")
    return {
        "batch_id": f"B-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "total": len(results),
        "files": len(names),
        "ok": ok,
        "repairable": repairable,
        "scrap": scrap,
        "errors": len(errors),
        "results": results,
        "error_details": errors[:20],
    }


def _thumbnail(image: np.ndarray, width: int = 120) -> str:
    """Return a small JPEG data-URL preview of an image."""
    h, w = image.shape[:2]
    scale = width / w
    thumb = cv2.resize(image, (width, max(1, int(h * scale))))
    ok, buf = cv2.imencode(".jpg", thumb, [cv2.IMWRITE_JPEG_QUALITY, 70])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode("ascii")


# --------------------------------------------------------------------- analytics
def _date_range(
    start: date | None = Query(None, alias="start"),
    end: date | None = Query(None, alias="end"),
) -> list:
    if start and end:
        start_dt = datetime.combine(start, datetime.min.time())
        end_dt = datetime.combine(end, datetime.max.time())
        return get_inspections_between(start_dt, end_dt)
    return get_all_inspections()


@app.get("/api/analytics")
def api_analytics(start: date | None = None, end: date | None = None) -> dict:
    rows = _date_range(start, end)
    total = len(rows)
    ok = sum(1 for r in rows if r.status == "OK")
    repairable = sum(1 for r in rows if r.status == "REPAIRABLE")
    scrap = sum(1 for r in rows if r.status == "SCRAP")

    defect_counts: dict[str, int] = {}
    for r in rows:
        if r.defect_type and r.defect_type != "no_defect":
            defect_counts[r.defect_type] = defect_counts.get(r.defect_type, 0) + 1

    defects = sorted(
        (
            {"name": name, "count": count}
            for name, count in defect_counts.items()
        ),
        key=lambda d: d["count"],
        reverse=True,
    )
    for d in defects:
        d["pct"] = round(100 * d["count"] / max(total, 1), 1)

    most_common = defects[0]["name"] if defects else "None"
    most_common_pct = defects[0]["pct"] if defects else 0.0

    total_repair_cost = sum(r.repair_cost for r in rows)
    avg_repair_cost = round(total_repair_cost / max(repairable + scrap, 1), 2)

    yield_series = _yield_series(rows)
    cost_series = _cost_series(rows)

    return {
        "total": total,
        "ok": ok,
        "repairable": repairable,
        "scrap": scrap,
        "yield_pct": round(100 * ok / max(total, 1), 1),
        "scrap_rate": round(100 * scrap / max(total, 1), 1),
        "avg_repair_cost": avg_repair_cost,
        "most_common_defect": most_common,
        "most_common_pct": most_common_pct,
        "defects": defects,
        "yield_series": yield_series,
        "cost_series": cost_series,
    }


def _yield_series(rows) -> list[dict]:
    by_day: dict[str, dict[str, int]] = {}
    for r in rows:
        key = r.timestamp.date().isoformat()
        bucket = by_day.setdefault(key, {"total": 0, "ok": 0})
        bucket["total"] += 1
        if r.status == "OK":
            bucket["ok"] += 1
    return [
        {"date": key, "yield": round(100 * b["ok"] / b["total"], 1)}
        for key, b in sorted(by_day.items())
    ]


def _cost_series(rows) -> list[dict]:
    by_day: dict[str, float] = {}
    for r in rows:
        key = r.timestamp.date().isoformat()
        by_day[key] = by_day.get(key, 0.0) + r.repair_cost
    return [
        {"date": key, "cost": round(cost, 2)}
        for key, cost in sorted(by_day.items())
    ]


@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str) -> FileResponse:
    if full_path.startswith(("api/", "heatmaps/", "uploads/")) or full_path == "":
        return _serve_spa(full_path)
    candidate = DIST_DIR / full_path
    if candidate.is_file():
        return FileResponse(candidate)
    return _serve_spa(full_path)
