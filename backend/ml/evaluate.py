"""Evaluate a trained PCB defect model on the held-out test set.

Computes the confusion matrix, per-class precision/recall/F1
(``sklearn.classification_report``) and overall accuracy. Writes:

    ml/saved_models/metrics.json        per-class + overall metrics
    ml/saved_models/confusion_matrix.png

Usage:
    python ml/evaluate.py --model ml/saved_models/efficientnet_b0.h5
"""

import argparse
import json
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

import numpy as np
import tensorflow as tf
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)

from services.preprocessing import (
    CLASS_NAMES,
    load_dataset,
    print_class_summary,
    split_stratified,
)

SAVED_MODELS_DIR = BACKEND_ROOT / "ml" / "saved_models"
TARGET_CLASSES = set(CLASS_NAMES)


def predict_proba(model, X: np.ndarray) -> np.ndarray:
    return model.predict(X, verbose=0)


def evaluate(model_path: Path, processed_dir: Path, out_dir: Path) -> None:
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model not found: {model_path}. Train it first "
            "(python ml/train_efficientnet.py or ml/finetune_efficientnet.py)."
        )

    model = tf.keras.models.load_model(str(model_path))

    print(f"Loading test split from {processed_dir} ...")
    images, labels, class_names = load_dataset(str(processed_dir))
    print_class_summary(labels, class_names, "Class distribution (all crops)")

    # Identical deterministic split used by the training scripts.
    _, _, _, _, X_test, y_test = split_stratified(images, labels)

    print("\nPredicting on test set ...")
    probs = predict_proba(model, X_test)
    y_pred = np.argmax(probs, axis=1)

    classes_in_pred = {class_names[i] for i in set(y_pred.tolist())}
    missing = TARGET_CLASSES - classes_in_pred
    if missing:
        print(f"[warn] classes never predicted: {sorted(missing)}")

    overall_acc = accuracy_score(y_test, y_pred)
    print(f"\nOverall test accuracy: {overall_acc:.4f}")

    report = classification_report(
        y_test, y_pred, target_names=class_names, output_dict=True, zero_division=0
    )

    cm = confusion_matrix(y_test, y_pred, labels=range(len(class_names)))

    # ---- Confusion matrix image ----
    fig, ax = plt.subplots(figsize=(8, 7))
    im = ax.imshow(cm, interpolation="nearest", cmap="Blues")
    ax.figure.colorbar(im, ax=ax)
    ax.set(
        xticks=np.arange(len(class_names)),
        yticks=np.arange(len(class_names)),
        xticklabels=class_names,
        yticklabels=class_names,
        xlabel="Predicted",
        ylabel="True",
        title="Confusion Matrix",
    )
    plt.setp(ax.get_xticklabels(), rotation=45, ha="right", rotation_mode="anchor")
    thresh = cm.max() / 2.0 if cm.max() > 0 else 1.0
    for i in range(len(class_names)):
        for j in range(len(class_names)):
            ax.text(j, i, format(cm[i, j], "d"),
                    ha="center", va="center",
                    color="white" if cm[i, j] > thresh else "black")
    fig.tight_layout()

    out_dir.mkdir(parents=True, exist_ok=True)
    cm_path = out_dir / "confusion_matrix.png"
    fig.savefig(cm_path, dpi=150)
    plt.close(fig)
    print(f"[ok] confusion matrix saved to {cm_path}")

    # ---- metrics.json ----
    per_class = {
        cls: {
            "precision": round(float(report[cls]["precision"]), 4),
            "recall": round(float(report[cls]["recall"]), 4),
            "f1": round(float(report[cls]["f1-score"]), 4),
            "support": int(report[cls]["support"]),
        }
        for cls in class_names
    }
    metrics = {
        "model": model_path.name,
        "overall_accuracy": round(float(overall_acc), 4),
        "macro_precision": round(float(precision_score(y_test, y_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_test, y_pred, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_test, y_pred, average="macro", zero_division=0)), 4),
        "per_class": per_class,
        "test_samples": int(len(y_test)),
        "classes": class_names,
    }
    metrics_path = out_dir / "metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"[ok] metrics written to {metrics_path}")

    print("\nPer-class report:")
    for cls in class_names:
        p = per_class[cls]
        print(f"  {cls:20s} prec={p['precision']:.4f} rec={p['recall']:.4f} "
              f"f1={p['f1']:.4f}  n={p['support']}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path,
                        default=SAVED_MODELS_DIR / "efficientnet_b0.h5")
    parser.add_argument("--processed-dir", type=Path,
                        default=BACKEND_ROOT / "data" / "processed")
    parser.add_argument("--out-dir", type=Path, default=SAVED_MODELS_DIR)
    args = parser.parse_args()

    evaluate(args.model, args.processed_dir, args.out_dir)


if __name__ == "__main__":
    main()
