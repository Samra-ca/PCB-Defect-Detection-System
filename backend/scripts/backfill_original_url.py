"""Backfill ``original_url`` for inspections saved before the column existed.

Old uploads live in ``backend/static/uploads/`` as ``<epoch>_<original_name>``.
We match each inspection with an empty ``original_url`` against the newest
matching upload file and update the row in place.

Usage:
    python scripts/backfill_original_url.py
"""

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import select
from sqlalchemy.orm import Session

from db.models import Inspection
from services.database import engine

UPLOADS_DIR = BACKEND_ROOT / "static" / "uploads"


def main() -> None:
    if not UPLOADS_DIR.is_dir():
        print(f"[skip] no uploads dir at {UPLOADS_DIR}")
        return

    files = list(UPLOADS_DIR.iterdir())
    # Map original name -> newest matching upload file name.
    best: dict[str, str] = {}
    for fp in sorted(files, key=lambda p: p.stat().st_mtime, reverse=True):
        name = fp.name
        # Split off the leading "<epoch>_" prefix added at save time.
        if "_" in name:
            orig = name.split("_", 1)[1]
        else:
            orig = name
        if orig not in best:
            best[orig] = name

    with Session(engine) as session:
        stmt = select(Inspection).where(Inspection.original_url == "")
        rows = list(session.scalars(stmt))
        updated = 0
        for r in rows:
            upload_name = best.get(r.image_name)
            if not upload_name:
                continue
            r.original_url = f"/uploads/{upload_name}"
            updated += 1
        session.commit()
        print(f"[ok] backfilled original_url for {updated} of {len(rows)} records")


if __name__ == "__main__":
    main()
