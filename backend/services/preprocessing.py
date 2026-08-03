"""Image preprocessing for CNN classification.

Pipeline:
    1. Load crops from ``data/processed/<class>/``
    2. Resize to 224x224 and normalize to [0, 1]
    3. Stratified train/val/test split (70/15/15)
    4. Data augmentation (rotation, flip, brightness) applied ONLY to
       the training set
    5. Class-count summary printed so imbalance is visible up front
       (spur / mouse_bite tend to be under-represented).

Exposes a shared ``preprocess(image)`` used for single-image inference,
plus dataset-building helpers used by the training scripts.
"""

from pathlib import Path

import cv2
import numpy as np

from sklearn.model_selection import train_test_split

CLASS_NAMES = [
    "missing_hole",
    "mouse_bite",
    "open_circuit",
    "short",
    "spur",
    "spurious_copper",
]
TARGET_SIZE = (96, 96)

# Classes that historically have the fewest samples. Flagged so that
# class_weight can be applied during training.
LOW_SAMPLE_CLASSES = {"spur", "mouse_bite"}

SEED = 42


def preprocess(image_path: str) -> np.ndarray:
    """Load an image from disk, resize to 224x224, normalize to [0, 1]."""
    img = cv2.imread(str(image_path))
    if img is None:
        raise FileNotFoundError(f"Cannot read image: {image_path}")
    return preprocess_image(img)


def preprocess_image(img: np.ndarray) -> np.ndarray:
    """Resize to TARGET_SIZE and normalize a BGR image to [0, 1] float."""
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    img = cv2.resize(img, TARGET_SIZE, interpolation=cv2.INTER_AREA)
    return img.astype(np.float32) / 255.0


def load_dataset(processed_dir="data/processed") -> tuple[np.ndarray, np.ndarray, list[str]]:
    """Load all class folders from the processed dir.

    Returns
    -------
    images : np.ndarray  (N, 224, 224, 3) float32 in [0, 1]
    labels : np.ndarray  (N,) int64 class indices
    class_names : list[str]  index -> class name
    """
    base = Path(processed_dir)
    class_names = [c for c in CLASS_NAMES if (base / c).is_dir()]
    if not class_names:
        raise FileNotFoundError(
            f"No class folders found in {base}. Run "
            "`python scripts/voc_to_classification.py` first."
        )

    images, labels = [], []
    for idx, cls in enumerate(class_names):
        files = sorted((base / cls).glob("*.png"))
        print(f"  {cls:20s} {len(files)}")
        for fp in files:
            images.append(preprocess(str(fp)))
            labels.append(idx)

    if not images:
        raise FileNotFoundError(f"No images found under {base}")
    return (
        np.stack(images).astype(np.float32),
        np.asarray(labels, dtype=np.int64),
        class_names,
    )


def split_stratified(
    images: np.ndarray,
    labels: np.ndarray,
    val_size: float = 0.15,
    test_size: float = 0.15,
    random_state: int = SEED,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Stratified 70/15/15 train/val/test split preserving class balance."""
    X_train, X_tmp, y_train, y_tmp = train_test_split(
        images, labels, test_size=val_size + test_size,
        stratify=labels, random_state=random_state,
    )
    val_ratio = val_size / (val_size + test_size)
    X_val, X_test, y_val, y_test = train_test_split(
        X_tmp, y_tmp, test_size=1.0 - val_ratio,
        stratify=y_tmp, random_state=random_state,
    )
    return X_train, y_train, X_val, y_val, X_test, y_test


def augment(image: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Return one augmented variant of a normalized [0, 1] image."""
    img = image.copy()

    rot = rng.integers(0, 4)
    if rot != 0:
        k = {1: cv2.ROTATE_90_CLOCKWISE, 2: cv2.ROTATE_180, 3: cv2.ROTATE_90_COUNTERCLOCKWISE}[rot]
        img = cv2.rotate(img, k)

    flip_code = rng.integers(0, 3) - 1  # -1, 0, 1
    if flip_code != 0:
        img = cv2.flip(img, int(flip_code))

    brightness = rng.uniform(0.7, 1.3)
    img = np.clip(img * brightness, 0.0, 1.0)

    return img


def augment_batch(
    images: np.ndarray,
    labels: np.ndarray,
    variants_per_image: int = 2,
    random_state: int = SEED,
) -> tuple[np.ndarray, np.ndarray]:
    """Expand the training set with augmented copies (train-only step)."""
    rng = np.random.default_rng(random_state)
    out_images = list(images)
    out_labels = list(labels)
    for i in range(len(images)):
        for _ in range(variants_per_image):
            out_images.append(augment(images[i], rng))
            out_labels.append(labels[i])
    return np.stack(out_images).astype(np.float32), np.asarray(out_labels, dtype=np.int64)


def print_class_summary(labels: np.ndarray, class_names: list[str], title: str) -> None:
    """Print per-class counts and flag low-sample classes."""
    print(f"\n{title}")
    counts = np.bincount(labels, minlength=len(class_names))
    for idx, cls in enumerate(class_names):
        flag = "  <-- LOW SAMPLE (use class_weight)" if cls in LOW_SAMPLE_CLASSES else ""
        print(f"  {cls:20s} {counts[idx]:5d}{flag}")
    if np.any(np.diff(counts) > 0) or len(class_names) < 6:
        print("  [warn] class imbalance detected - consider class_weight "
              "in the training loss.")


def class_weights(labels: np.ndarray, class_names: list[str]) -> dict[int, float]:
    """Inverse-frequency class weights for use in model.fit(class_weight=...)."""
    counts = np.bincount(labels, minlength=len(class_names)).astype(np.float64)
    weights = counts.sum() / (len(class_names) * counts)
    return {i: float(w) for i, w in enumerate(weights)}


def build_dataset(processed_dir="data/processed", augment_variants: int = 2) -> dict:
    """End-to-end: load, normalize, stratified split, augment train only.

    Returns a dict with keys:
        X_train, y_train, X_val, y_val, X_test, y_test, class_names
    """
    images, labels, class_names = load_dataset(processed_dir)

    print_class_summary(labels, class_names, "Class distribution (all crops)")
    print(f"Loaded {len(images)} images, {len(class_names)} classes")

    X_train, y_train, X_val, y_val, X_test, y_test = split_stratified(
        images, labels
    )

    if augment_variants > 0:
        X_train, y_train = augment_batch(
            X_train, y_train, variants_per_image=augment_variants
        )

    print_class_summary(y_train, class_names, "Train split (augmented)")
    print_class_summary(y_val, class_names, "Validation split")
    print_class_summary(y_test, class_names, "Test split")

    return {
        "X_train": X_train, "y_train": y_train,
        "X_val": X_val, "y_val": y_val,
        "X_test": X_test, "y_test": y_test,
        "class_names": class_names,
    }
