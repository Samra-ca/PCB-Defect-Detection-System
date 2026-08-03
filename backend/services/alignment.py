"""Board alignment via ORB feature matching + homography.

Aligns a camera/uploaded PCB image to a defect-free reference template
so that skewed or rotated captures are normalized before detection.

If feature matching fails (too few matches, no homography, unreadable
images) the original image is returned unchanged instead of crashing.
"""

from pathlib import Path

import cv2
import numpy as np

MIN_MATCHES = 10
MAX_FEATURES = 1000
RATIO_THRESHOLD = 0.75
RANSAC_REPROJ_THRESHOLD = 5.0


def _as_bgr_image(image) -> np.ndarray | None:
    if isinstance(image, (str, Path)):
        return cv2.imread(str(image))
    return image


def align(image, reference=None) -> np.ndarray:
    """Align ``image`` to a defect-free ``reference`` board image.

    Parameters
    ----------
    image : str | Path | np.ndarray
        Uploaded/camera capture (BGR array or path).
    reference : str | Path | np.ndarray | None
        Defect-free template. If None, the image is returned unchanged.

    Returns
    -------
    np.ndarray
        Warped image matching the reference geometry, or the original
        image if matching fails.
    """
    img = _as_bgr_image(image)
    if img is None:
        return np.asarray(image) if not isinstance(image, (str, Path)) else None

    if reference is None:
        return img

    ref = _as_bgr_image(reference)
    if ref is None:
        return img

    orb = cv2.ORB_create(MAX_FEATURES)
    kp_ref, des_ref = orb.detectAndCompute(ref, None)
    kp_img, des_img = orb.detectAndCompute(img, None)

    if des_ref is None or des_img is None:
        return img
    if len(kp_ref) < MIN_MATCHES or len(kp_img) < MIN_MATCHES:
        return img

    # Match reference descriptors -> image descriptors.
    bf = cv2.BFMatcher(cv2.NORM_HAMMING)
    knn = bf.knnMatch(des_ref, des_img, k=2)
    good = [
        m for m, n in knn
        if m.distance < RATIO_THRESHOLD * n.distance
    ]
    if len(good) < MIN_MATCHES:
        return img

    # Good matches: m.queryIdx -> reference keypoints,
    #               m.trainIdx -> image keypoints.
    src_pts = np.float32([kp_img[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    dst_pts = np.float32([kp_ref[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)

    homography, inliers = cv2.findHomography(
        src_pts, dst_pts, cv2.RANSAC, RANSAC_REPROJ_THRESHOLD
    )
    # Reject degenerate/unreliable homographies (e.g. ambiguous patterns).
    if homography is None or inliers is None or int(inliers.sum()) < MIN_MATCHES:
        return img

    h_ref, w_ref = ref.shape[:2]
    try:
        aligned = cv2.warpPerspective(img, homography, (w_ref, h_ref))
    except cv2.error:
        return img

    return aligned
