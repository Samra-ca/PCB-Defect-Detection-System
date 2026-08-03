"""Fine-tune the head-trained EfficientNetB0 on real PCB data.

Loads ``ml/saved_models/efficientnet_b0.h5`` (head-only checkpoint),
unfreezes the base from a chosen block onward, and fine-tunes with a low
learning rate. This is the CPU-frugal follow-up to ``train_efficientnet.py``
-- it skips the frozen-head phase entirely.

Usage:
    python ml/finetune_efficientnet.py [--epochs 20] [--batch-size 64]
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

from tensorflow import keras

SAVED_MODELS_DIR = BACKEND_ROOT / "ml" / "saved_models"
PLOTS_DIR = BACKEND_ROOT / "ml" / "plots"

CHECKPOINT = SAVED_MODELS_DIR / "efficientnet_b0.h5"
META_PATH = SAVED_MODELS_DIR / "efficientnet_b0_meta.json"
INPUT_SHAPE = (224, 224, 3)


def find_base(model: keras.Model) -> keras.Model:
    """Locate the EfficientNetB0 submodel inside the classifier."""
    for layer in model.layers:
        if hasattr(layer, "layers") and len(layer.layers) > 0:
            names = {l.name for l in layer.layers}
            if any(n.startswith("block") for n in names):
                return layer
    raise ValueError("No nested base submodel found in the checkpoint")


def set_finetunable(base: keras.Model, from_block: str = "block6") -> None:
    """Unfreeze base layers from ``from_block`` onward; keep earlier frozen."""
    fine_tuned = 0
    for layer in base.layers:
        if layer.name.startswith(from_block):
            layer.trainable = True
            fine_tuned += 1
        else:
            layer.trainable = False
    base.trainable = True
    print(f"[info] fine-tuning {fine_tuned} layers from '{from_block}' onward")


def plot_history(history: keras.callbacks.History, save_path: Path) -> None:
    epochs = range(1, len(history.history["loss"]) + 1)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))
    ax1.plot(epochs, history.history["accuracy"], label="train accuracy")
    ax1.plot(epochs, history.history["val_accuracy"], label="val accuracy")
    ax1.set_title("Accuracy")
    ax1.legend()
    ax1.grid(True)
    ax2.plot(epochs, history.history["loss"], label="train loss")
    ax2.plot(epochs, history.history["val_loss"], label="val loss")
    ax2.set_title("Loss")
    ax2.legend()
    ax2.grid(True)
    fig.tight_layout()
    save_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(save_path, dpi=150)
    plt.close(fig)
    print(f"[ok] history plots saved to {save_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--processed-dir", default=str(BACKEND_ROOT / "data" / "processed"))
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--lr", type=float, default=1e-5)
    parser.add_argument("--finetune-from", default="block6")
    args = parser.parse_args()

    if not CHECKPOINT.exists():
        raise FileNotFoundError(
            f"No checkpoint at {CHECKPOINT}. Run `python ml/train_efficientnet.py` first."
        )

    from services.preprocessing import build_dataset, class_weights

    data = build_dataset(args.processed_dir, augment_variants=0)
    class_names = data["class_names"]
    num_classes = len(class_names)
    X_train, y_train = data["X_train"], keras.utils.to_categorical(data["y_train"], num_classes)
    X_val, y_val = data["X_val"], keras.utils.to_categorical(data["y_val"], num_classes)
    X_test, y_test = data["X_test"], keras.utils.to_categorical(data["y_test"], num_classes)
    weights = class_weights(data["y_train"], class_names)

    model = keras.models.load_model(str(CHECKPOINT))
    base = find_base(model)
    set_finetunable(base, from_block=args.finetune_from)

    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=args.lr),
        loss="categorical_crossentropy",
        metrics=["accuracy"],
    )
    print(f"[info] dataset: {len(X_train)} train / {len(X_val)} val / {len(X_test)} test")
    print(f"[info] class_weight: { {class_names[i]: round(w, 3) for i, w in weights.items()} }")

    callbacks = [
        keras.callbacks.EarlyStopping(monitor="val_loss", patience=8, restore_best_weights=True, verbose=1),
        keras.callbacks.ModelCheckpoint(str(CHECKPOINT), monitor="val_accuracy", save_best_only=True, verbose=1),
        keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=3, min_lr=1e-7, verbose=1),
    ]
    history = model.fit(
        X_train, y_train,
        batch_size=args.batch_size,
        epochs=args.epochs,
        validation_data=(X_val, y_val),
        class_weight=weights,
        callbacks=callbacks,
        verbose=1,
    )

    plot_history(history, PLOTS_DIR / "efficientnet_b0_finetune_history.png")

    test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
    print(f"\nTest loss: {test_loss:.4f} | Test accuracy: {test_acc:.4f}")

    model.save(CHECKPOINT)
    print(f"[ok] model saved to {CHECKPOINT}")

    meta = {
        "model": "efficientnet_b0",
        "input_shape": list(INPUT_SHAPE),
        "classes": class_names,
        "lr_finetune": args.lr,
        "finetune_from": args.finetune_from,
        "best_val_acc": float(max(history.history["val_accuracy"])),
        "test_accuracy": float(test_acc),
        "test_loss": float(test_loss),
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[ok] metadata written to {META_PATH}")


if __name__ == "__main__":
    main()
