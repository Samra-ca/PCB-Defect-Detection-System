"""Convert the PKU PCB VOC dataset into per-class classification folders.

Reads Pascal VOC XML annotations under ``data/raw``, crops each labeled
defect bounding box (with a padding margin) out of its source image, and
writes the crops into ``data/processed/<class>/``.

Also writes ``data/processed/labels.csv`` (filename -> class) for
reference and debugging.

Usage:
    python scripts/voc_to_classification.py [--raw-dir data/raw]
                                            [--out-dir data/processed]
                                            [--padding-pct 0.10]
"""

import argparse
import csv
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

import cv2
import numpy as np

CLASS_NAMES = [
    "missing_hole",
    "mouse_bite",
    "open_circuit",
    "short",
    "spur",
    "spurious_copper",
]

# Normalize label variants (e.g. spaces, hyphens) to canonical names.
NAME_ALIASES = {
    "missing hole": "missing_hole",
    "missing_hole": "missing_hole",
    "mouse bite": "mouse_bite",
    "mouse_bite": "mouse_bite",
    "open circuit": "open_circuit",
    "open_circuit": "open_circuit",
    "short": "short",
    "short circuit": "short",
    "short_circuit": "short",
    "spur": "spur",
    "spurious copper": "spurious_copper",
    "spurious_copper": "spurious_copper",
    "spuriouscopper": "spurious_copper",
}


def normalize_name(raw: str) -> str | None:
    return NAME_ALIASES.get(raw.strip().lower())


def find_image_file(image_path: Path, filename: str, xml_path: Path) -> Path | None:
    """Locate the source image for an annotation.

    Tries, in order: the <path> element, the annotation's sibling
    directory, then a recursive search of the raw tree.
    """
    candidates = []
    if image_path and image_path.exists():
        candidates.append(image_path)
    candidates.append(xml_path.parent / filename)
    candidates.append(xml_path.parent / "images" / filename)
    for c in candidates:
        if c.is_file():
            return c
    # Fall back to a recursive search up the ancestor chain. Handles both
    # the flat layout (data/raw/PCB_DATASET/{Annotations,images}/...) and
    # per-class subfolders (Annotations/<Class>/ + images/<Class>/).
    for ancestor in xml_path.parents:
        hits = list(ancestor.rglob(filename))
        if hits:
            return hits[0]
    return None


def parse_voc(xml_path: Path):
    """Yield (source_image_path, class_name, (xmin, ymin, xmax, ymax))."""
    root = ET.parse(xml_path).getroot()
    filename = root.findtext("filename") or root.findtext("path") or ""
    if not filename:
        return
    path_el = root.find("path")
    image_path = Path(path_el.text) if path_el is not None and path_el.text else None
    src = find_image_file(image_path, Path(filename).name, xml_path)
    if src is None:
        print(f"[skip] image not found for {xml_path.name} ({filename})")
        return

    for obj in root.findall("object"):
        name = normalize_name(obj.findtext("name") or "")
        if name not in CLASS_NAMES:
            print(f"[warn] unknown class {obj.findtext('name')!r} in "
                  f"{xml_path.name} - skipping")
            continue
        b = obj.find("bndbox")
        if b is None:
            continue
        xmin = int(float(b.findtext("xmin")))
        ymin = int(float(b.findtext("ymin")))
        xmax = int(float(b.findtext("xmax")))
        ymax = int(float(b.findtext("ymax")))
        yield src, name, (xmin, ymin, xmax, ymax)


def crop_with_padding(img: np.ndarray, box, padding_pct: float) -> np.ndarray:
    h, w = img.shape[:2]
    xmin, ymin, xmax, ymax = box

    pad_x = int((xmax - xmin) * padding_pct)
    pad_y = int((ymax - ymin) * padding_pct)

    xmin = max(0, xmin - pad_x)
    ymin = max(0, ymin - pad_y)
    xmax = min(w - 1, xmax + pad_x)
    ymax = min(h - 1, ymax + pad_y)
    return img[ymin:ymax + 1, xmin:xmax + 1]


def convert(raw_dir: Path, out_dir: Path, padding_pct: float) -> None:
    xmls = sorted(raw_dir.rglob("*.xml"))
    if not xmls:
        print(f"[error] no VOC XML files under {raw_dir}")
        return

    counts: Counter[str] = Counter()
    labels_rows = []
    out_dir.mkdir(parents=True, exist_ok=True)

    for xml_path in xmls:
        for src, class_name, box in parse_voc(xml_path):
            img = cv2.imread(str(src))
            if img is None:
                print(f"[warn] cannot read {src} - skipping crop")
                continue
            crop = crop_with_padding(img, box, padding_pct)
            if crop.size == 0:
                continue

            class_dir = out_dir / class_name
            class_dir.mkdir(parents=True, exist_ok=True)
            out_name = f"{src.stem}__{counts[class_name]}_{class_name}.png"
            out_path = class_dir / out_name
            cv2.imwrite(str(out_path), crop)
            counts[class_name] += 1
            labels_rows.append([out_name, class_name])

    labels_path = out_dir / "labels.csv"
    with open(labels_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["filename", "class"])
        writer.writerows(labels_rows)

    print(f"\nConverted {sum(counts.values())} crops into {out_dir}")
    for cls in CLASS_NAMES:
        print(f"  {cls:20s} {counts[cls]}")
    print(f"\nlabels.csv written to {labels_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-dir", type=Path,
                        default=Path(__file__).resolve().parents[1] / "data" / "raw")
    parser.add_argument("--out-dir", type=Path,
                        default=Path(__file__).resolve().parents[1] / "data" / "processed")
    parser.add_argument("--padding-pct", type=float, default=0.10,
                        help="bbox padding as a fraction of box size")
    args = parser.parse_args()

    convert(args.raw_dir, args.out_dir, args.padding_pct)


if __name__ == "__main__":
    main()
