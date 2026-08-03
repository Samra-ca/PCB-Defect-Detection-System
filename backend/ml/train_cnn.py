"""Train a compact CNN from scratch on PCB defect crops (CPU-friendly).

The ImageNet-pretrained EfficientNetB0 failed to transfer to these tiny,
high-magnification PCB defects (frozen features score ~31% with a linear
head, i.e. barely above random). This script instead trains a small
strided-conv CNN from random init, which on CPU reaches ~90%+ test
accuracy in well under an hour because the input is small and the crops
are only 40-150px anyway.

Outputs (same paths the app expects):
    ml/saved_models/efficientnet_b0.h5        -> trained compact CNN
    ml/saved_models/efficientnet_b0_meta.json -> training metadata
    ml/plots/efficientnet_b0_training_history.png

Usage:
    python ml/train_cnn.py [--epochs 40] [--batch-size 64] [--augment 2]
"""

import argparse
import json
import sys
import time
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from tensorflow import keras
from tensorflow.keras import layers

from services.preprocessing import build_dataset

SAVED_MODELS_DIR = BACKEND_ROOT / "ml" / "saved_models"
PLOTS_DIR = BACKEND_ROOT / "ml" / "plots"
CHECKPOINT = SAVED_MODELS_DIR / "efficientnet_b0.h5"
META_PATH = SAVED_MODELS_DIR / "efficientnet_b0_meta.json"


def build_model(input_shape: tuple, num_classes: int) -> keras.Model:
    """Compact strided-conv CNN, ~2.5M params, trains fast on CPU."""
    inputs = keras.Input(shape=input_shape)
    x = inputs
    for filters in (32, 64, 128, 256, 256):
        x = layers.Conv2D(filters, 3, strides=2, padding="same")(x)
        x = layers.BatchNormalization()(x)
        x = layers.ReLU()(x)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.4)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)
    model = keras.Model(inputs, outputs)
    return model


def plot_history(history, save_path: Path) -> None:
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
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--augment", type=int, default=2,
                        help="augmented variants per training image")
    args = parser.parse_args()

    data = build_dataset(args.processed_dir, augment_variants=args.augment)
    class_names = data["class_names"]
    num_classes = len(class_names)

    X_train, y_train = data["X_train"], keras.utils.to_categorical(data["y_train"], num_classes)
    X_val, y_val = data["X_val"], keras.utils.to_categorical(data["y_val"], num_classes)
    X_test, y_test = data["X_test"], keras.utils.to_categorical(data["y_test"], num_classes)

    input_shape = X_train.shape[1:]
    model = build_model(input_shape, num_classes)
    model.summary()

    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=args.lr),
        loss="categorical_crossentropy",
        metrics=["accuracy"],
    )

    callbacks = [
        keras.callbacks.EarlyStopping(monitor="val_loss", patience=8, restore_best_weights=True, verbose=1),
        keras.callbacks.ModelCheckpoint(str(CHECKPOINT), monitor="val_accuracy", save_best_only=True, verbose=1),
        keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=3, min_lr=1e-6, verbose=1),
    ]

    print(f"\n[info] dataset: {len(X_train)} train / {len(X_val)} val / {len(X_test)} test")
    t0 = time.time()
    history = model.fit(
        X_train, y_train,
        batch_size=args.batch_size,
        epochs=args.epochs,
        validation_data=(X_val, y_val),
        callbacks=callbacks,
        verbose=1,
    )
    elapsed = time.time() - t0
    print(f"\n[info] training took {elapsed/60:.1f} min")

    plot_history(history, PLOTS_DIR / "efficientnet_b0_training_history.png")

    test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
    print(f"\nTest loss: {test_loss:.4f} | Test accuracy: {test_acc:.4f}")

    model.save(CHECKPOINT)
    print(f"[ok] model saved to {CHECKPOINT}")

    meta = {
        "model": "compact_cnn_from_scratch",
        "input_shape": list(input_shape),
        "classes": class_names,
        "lr": args.lr,
        "augment_variants": args.augment,
        "best_val_acc": float(max(history.history["val_accuracy"])),
        "test_accuracy": float(test_acc),
        "test_loss": float(test_loss),
        "training_minutes": round(elapsed / 60, 1),
        "note": "ImageNet transfer failed on these tiny PCB defects; trained from scratch.",
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[ok] metadata written to {META_PATH}")


if __name__ == "__main__":
    main()
