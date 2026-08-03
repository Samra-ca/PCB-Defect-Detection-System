"""Inference pipeline for the PCB defect detection app.

``detect_defect`` is the single entry point used by the API:
 
    alignment -> preprocessing -> model prediction -> Grad-CAM -> business logic

Returns a dict:
    {defect_type, confidence, heatmap_path, repair_cost, status, ...}
"""

from functools import lru_cache
from pathlib import Path

import numpy as np
from tensorflow import keras

from services.alignment import align
from services.business_logic import OK, evaluate_board, estimate_repair_cost
from services.gradcam import generate_heatmap
from services.preprocessing import CLASS_NAMES, preprocess_image

BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL = BACKEND_ROOT / "ml" / "saved_models" / "efficientnet_b0.h5"

CONFIDENCE_THRESHOLD = 0.5


@lru_cache(maxsize=1)
def load_model() -> keras.Model:
    """Load the trained EfficientNetB0 model once (cached per session)."""
    if not DEFAULT_MODEL.exists():
        raise FileNotFoundError(
            f"No model at {DEFAULT_MODEL}. Train it first "
            "(`python ml/train_efficientnet.py`)."
        )
    return keras.models.load_model(str(DEFAULT_MODEL))


def detect_defect(
    image,
    board_value: float = 100.0,
    template=None,
) -> dict:
    """Run the full detection pipeline on a single image.

    Parameters
    ----------
    image : str | Path | np.ndarray
        Uploaded/camera PCB image (path or BGR array).
    board_value : float
        Board replacement value used by the SCRAP decision.
    template : str | Path | np.ndarray | None
        Defect-free reference board for alignment (optional; skipped if
        None or if matching fails).

    Returns
    -------
    dict
        defect_type, confidence, heatmap_path, repair_cost, status.
        On any failure the dict is returned with status "ERROR" and an
        ``error`` key instead of crashing.
    """
    try:
        model = load_model()

        aligned = align(image, template)
        if aligned is None:
            raise ValueError("Could not read the image file (corrupt or unsupported).")

        x = preprocess_image(aligned)
        probs = model.predict(np.expand_dims(x, axis=0), verbose=0)[0]
        class_idx = int(np.argmax(probs))
        confidence = float(probs[class_idx])

        if confidence >= CONFIDENCE_THRESHOLD:
            defect_type = CLASS_NAMES[class_idx]
            repair_cost = estimate_repair_cost(defect_type)
            status, _ = evaluate_board([defect_type], board_value)
        else:
            defect_type = "no_defect"
            repair_cost = 0.0
            status, _ = evaluate_board([], board_value)

        heatmap_path = ""
        if status != OK:
            heatmap_path, _, _ = generate_heatmap(aligned, model=model)

        return {
            "defect_type": defect_type,
            "confidence": confidence,
            "heatmap_path": heatmap_path,
            "repair_cost": repair_cost,
            "status": status,
        }
    except Exception as exc:  # noqa: BLE001 - report gracefully to the UI
        return {
            "defect_type": None,
            "confidence": 0.0,
            "heatmap_path": "",
            "repair_cost": 0.0,
            "status": "ERROR",
            "error": str(exc),
        }
