"""Input validation: is this image actually a PCB?

The defect model is trained only on PCB crops, so feeding it a hand, a
document, or any random photo produces a meaningless (and misleading)
verdict. Before inference we run a cheap heuristic screen that rejects
non-PCB images with a human-readable reason.

Signals used (all computed on a downscaled copy):
    - soldermask color share  (green / blue / red / dark soldermask)
    - skin-tone share         (highly diagnostic of "a hand was shown")
    - edge density            (PCBs are covered in fine copper traces)
    - dominant color presence (plain/blank photos get rejected)

``validate_pcb`` returns ``(is_pcb, reason, scores)``.
"""

import cv2
import numpy as np

# Soldermask hue ranges in OpenCV H (0..180). Green is the most common
# PCB soldermask; blue and red follow.
SOLDERMASK_HUE_RANGES = [
    (35, 85),    # green
    (85, 130),   # blue
    (155, 180),  # red (wraps near 180)
    (0, 10),     # red (wrap-around)
]

# Skin tones cluster at low hue with meaningful saturation/value.
SKIN_HUE_RANGES = [(0, 25)]
SKIN_MIN_SAT = 30
SKIN_MIN_VAL = 40

EDGE_LOW = 0.03     # below this edge fraction -> too clean for a PCB
EDGE_HIGH = 0.16    # above this edge fraction -> strong PCB structure signal
COLOR_MIN = 0.50    # min soldermask color share to accept (real boards: p1 = 0.657)
SKIN_MAX = 0.30     # max allowed skin share


def _hsv(bgr: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    return hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]


def _mask_share(mask: np.ndarray) -> float:
    return float(mask.mean()) if mask.size else 0.0


def _soldermask_share(h, s, v) -> float:
    mask = np.zeros(h.shape, dtype=bool)
    for lo, hi in SOLDERMASK_HUE_RANGES:
        mask |= (h >= lo) & (h <= hi)
    mask &= s >= 40  # ignore grey/desaturated pixels
    return _mask_share(mask)


def _skin_share(h, s, v) -> float:
    mask = np.zeros(h.shape, dtype=bool)
    for lo, hi in SKIN_HUE_RANGES:
        mask |= (h >= lo) & (h <= hi)
    mask &= s >= SKIN_MIN_SAT
    mask &= v >= SKIN_MIN_VAL
    return _mask_share(mask)


def _edge_density(bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 60, 160)
    return float(edges.mean()) / 255.0


def _dominant_color_share(bgr: np.ndarray) -> float:
    """Fraction of pixels close to the single most common color."""
    px = bgr.reshape(-1, 3).astype(np.int16)
    # quantize to reduce noise
    q = (px // 16) * 16
    colors, counts = np.unique(q, axis=0, return_counts=True)
    return float(counts.max()) / max(len(px), 1)


def validate_pcb(bgr: np.ndarray) -> tuple[bool, str, dict]:
    """Screen an image for PCB-like structure.

    Returns (is_pcb, reason, scores). A non-PCB image returns
    (False, reason, ...) with a message suitable for showing the user.
    """
    if bgr is None:
        return False, "Could not decode the image.", {}

    # Work on a downscaled copy for speed.
    h0, w0 = bgr.shape[:2]
    scale = min(1.0, 224.0 / max(h0, w0))
    small = cv2.resize(bgr, (0, 0), fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

    h, s, v = _hsv(small)
    soldermask = _soldermask_share(h, s, v)
    skin = _skin_share(h, s, v)
    edge = _edge_density(small)
    dominant = _dominant_color_share(small)

    scores = {
        "soldermask_share": round(soldermask, 4),
        "skin_share": round(skin, 4),
        "edge_density": round(edge, 4),
        "dominant_color_share": round(dominant, 4),
    }

    # 1. Blank / uniform surfaces (blank sheet, solid colour) are not PCBs.
    if dominant >= 0.92 and edge < EDGE_LOW:
        return False, (
            "The image looks like a blank surface, not a PCB board."
        ), scores

    # 2. A mostly-skin image is almost certainly a hand/body part.
    if skin > SKIN_MAX and skin > soldermask:
        return False, (
            "The image looks like a hand or skin — not a PCB. "
            "Point the camera at the circuit board and try again."
        ), scores

    # 3. Soldermask colour is the strongest positive PCB signal
    #    (green/blue boards cover nearly the whole frame).
    if soldermask >= COLOR_MIN:
        return True, "PCB soldermask colors detected.", scores

    # 4. No soldermask colour: require dense copper-trace edges instead.
    if edge >= EDGE_HIGH:
        return True, "Dense copper-trace structure detected.", scores

    return False, (
        "No PCB detected — the image has no board soldermask or trace "
        "structure. Only PCB board images are supported."
    ), scores
