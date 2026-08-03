"""Download the PKU-Market-PCB defect dataset (VOC format).

Primary method: Kaggle API (``kaggle`` CLI or ``kagglehub`` package).
Fallback: clear manual-download instructions.

Dataset facts (verified Feb 2026):
  - Kaggle slug: ``akhatova/pcb-defects``
    https://www.kaggle.com/datasets/akhatova/pcb-defects
    "PCB Defects" - the Open Lab on Human-Robot Interaction, Peking
    University PCB dataset: 1386 images, 6 defect classes
    (missing_hole, mouse_bite, open_circuit, short, spur, spurious_copper),
    shipped in Pascal VOC format (images + XML bounding boxes).

Usage:
    python scripts/download_dataset.py

Downloads and unzips into ``data/raw/`` (``data/raw/PCB_DATASET``).
"""

import shutil
import subprocess
import sys
from pathlib import Path

RAW_DIR = Path(__file__).resolve().parents[1] / "data" / "raw"
KAGGLE_SLUG = "akhatova/pcb-defects"

MANUAL_INSTRUCTIONS = f"""
=======================================================================
MANUAL DOWNLOAD FALLBACK
=======================================================================
The automated download failed (no Kaggle API available in this
environment). Do this instead:

1. Create a Kaggle account at https://www.kaggle.com/account/login
   (or sign in if you already have one).

2. Get your API key:
   - Go to https://www.kaggle.com/settings
   - Scroll to the "API" section and click "Create New Token".
   - This downloads a `kaggle.json` file containing your username and key.

3. Place `kaggle.json` here (Windows):
     {Path.home() / ".kaggle" / "kaggle.json"}
   (On macOS/Linux: ~/.kaggle/kaggle.json)

4. Install the Kaggle CLI:
     pip install kaggle

5. Run the download again, or run directly:
     kaggle datasets download -d {KAGGLE_SLUG} --unzip -p {RAW_DIR}

Alternatively, download the zip from the dataset page in your browser
(https://www.kaggle.com/datasets/{KAGGLE_SLUG})
and extract it into {RAW_DIR} manually. The expected layout is:

  data/raw/PCB_DATASET/
      Annotations/   (Pascal VOC XML files)
      images/        (source images)
      PCB_USED/      (subset already used for the paper)
      rotation/      (rotated image/annotation pairs)
=======================================================================
"""


def _has(command: str) -> bool:
    return shutil.which(command) is not None


def download_with_kaggle_cli() -> bool:
    """Download via the `kaggle` CLI. Returns True on success."""
    if not _has("kaggle"):
        print("[skip] `kaggle` CLI not installed (pip install kaggle).")
        return False

    cmd = ["kaggle", "datasets", "download", "-d", KAGGLE_SLUG,
           "--unzip", "-p", str(RAW_DIR)]
    print("Running:", " ".join(cmd))
    result = subprocess.run(cmd)
    return result.returncode == 0


def download_with_kagglehub() -> bool:
    """Download via the `kagglehub` package. Returns True on success."""
    try:
        import kagglehub
    except ImportError:
        print("[skip] `kagglehub` not installed (pip install kagglehub).")
        return False

    print(f"Downloading {KAGGLE_SLUG} with kagglehub...")
    path = kagglehub.dataset_download(KAGGLE_SLUG)
    dest = RAW_DIR / "PCB_DATASET"
    shutil.move(path, dest)
    print(f"Dataset moved to {dest}")
    return True


def expected_files_present() -> bool:
    if not RAW_DIR.is_dir():
        return False
    return any(RAW_DIR.rglob("*.xml")) and any(RAW_DIR.rglob("*.jpg"))


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    if expected_files_present():
        print(f"[ok] VOC dataset already present in {RAW_DIR} - skipping download.")
        return

    if download_with_kaggle_cli() or download_with_kagglehub():
        print("Download finished.")
        if not expected_files_present():
            print("[warn] Download finished but no XML/JPG found - "
                  "double-check the dataset layout.")
        return

    print(MANUAL_INSTRUCTIONS)
    sys.exit(1)


if __name__ == "__main__":
    main()
