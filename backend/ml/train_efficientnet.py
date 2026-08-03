"""Train EfficientNetB0 via transfer learning on PCB defect crops.

Two-phase training:
    1. Head-only: EfficientNetB0 (ImageNet, include_top=False) frozen,
       train the new classification head with a moderate LR.
    2. Fine-tune: unfreeze the last blocks of the base and train with a
       low LR.

Target validation accuracy: ~97.8%. If the target is missed, the script
prints tuning hints (learning rate, augmentation variants, class
weights). The best model is saved to
``ml/saved_models/efficientnet_b0.h5``.

Usage:
    python ml/train_efficientnet.py --epochs-head 12 --epochs-finetune 20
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
from tensorflow import keras
from tensorflow.keras import layers
from tensorflow.keras.applications import EfficientNetB0

from services.preprocessing import build_dataset, class_weights

SAVED_MODELS_DIR = BACKEND_ROOT / "ml" / "saved_models"
PLOTS_DIR = BACKEND_ROOT / "ml" / "plots"

INPUT_SHAPE = (224, 224, 3)
NUM_CLASSES = 6
TARGET_VAL_ACC = 0.978


def build_model(num_classes=NUM_CLASSES) -> keras.Model:
    """EfficientNetB0 (frozen ImageNet base) + custom head."""
    base = EfficientNetB0(
        weights="imagenet",
        include_top=False,
        input_shape=INPUT_SHAPE,
    )
    base.trainable = False

    inputs = keras.Input(shape=INPUT_SHAPE)
    # Inputs arrive in [0, 1] (from build_dataset). EfficientNet's
    # preprocess_input maps [0,1] -> [-1,1] as 2*x - 1; Rescaling is
    # identical and Keras-serializable (unlike a Lambda).
    x = layers.Rescaling(scale=2.0, offset=-1.0)(inputs)
    x = base(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.4)(x)
    x = layers.Dense(512, activation="relu")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Dropout(0.4)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)

    model = keras.Model(inputs, outputs)
    return model, base


def set_finetunable(base: keras.Model, from_block: str = "block6") -> None:
    """Unfreeze base layers from a given block onward; keep earlier frozen."""
    base.trainable = True
    fine_tuned = 0
    for layer in base.layers:
        if layer.name.startswith(from_block):
            layer.trainable = True
            fine_tuned += 1
        else:
            layer.trainable = False
    base.trainable = True
    print(f"[info] fine-tuning {fine_tuned} layers from '{from_block}' onward "
          f"(of {len(base.layers)} base layers)")


def plot_history(history: keras.callbacks.History, save_path: Path) -> None:
    epochs = range(1, len(history.history["loss"]) + 1)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))
    ax1.plot(epochs, history.history["accuracy"], label="train accuracy")
    ax1.plot(epochs, history.history["val_accuracy"], label="val accuracy")
    ax1.set_title("Accuracy")
    ax1.set_xlabel("Epoch")
    ax1.set_ylabel("Accuracy")
    ax1.legend()
    ax1.grid(True)

    ax2.plot(epochs, history.history["loss"], label="train loss")
    ax2.plot(epochs, history.history["val_loss"], label="val loss")
    ax2.set_title("Loss")
    ax2.set_xlabel("Epoch")
    ax2.set_ylabel("Loss")
    ax2.legend()
    ax2.grid(True)

    fig.tight_layout()
    save_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(save_path, dpi=150)
    plt.close(fig)
    print(f"[ok] history plots saved to {save_path}")


def check_target(val_acc: float, meta: dict) -> None:
    if val_acc >= TARGET_VAL_ACC:
        print(f"[ok] val accuracy {val_acc:.4f} meets target {TARGET_VAL_ACC:.4f}")
        return
    print(
        f"\n[warn] val accuracy {val_acc:.4f} below target {TARGET_VAL_ACC:.4f}.\n"
        "Try one or more of:\n"
        "  --lr-head 5e-4          lower head LR\n"
        "  --lr-finetune 1e-5      fine-tune LR already low\n"
        "  --augment-variants 4    more train augmentation\n"
        "  --epochs-finetune 30    longer fine-tuning\n"
        "  --finetune-from block5  unfreeze more of the base\n"
    )


def train(
    processed_dir: str,
    epochs_head: int,
    epochs_finetune: int,
    batch_size: int,
    lr_head: float,
    lr_finetune: float,
    augment_variants: int,
    finetune_from: str,
) -> None:
    data = build_dataset(processed_dir, augment_variants=augment_variants)
    class_names = data["class_names"]
    num_classes = len(class_names)

    X_train, y_train = data["X_train"], keras.utils.to_categorical(data["y_train"], num_classes)
    X_val, y_val = data["X_val"], keras.utils.to_categorical(data["y_val"], num_classes)
    X_test, y_test = data["X_test"], keras.utils.to_categorical(data["y_test"], num_classes)

    weights = class_weights(data["y_train"], class_names)
    print("\nclass_weight:", {class_names[i]: round(w, 3) for i, w in weights.items()})

    model, base = build_model(num_classes=num_classes)
    model.summary()

    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    best_path = SAVED_MODELS_DIR / "efficientnet_b0.h5"

    # ---- Phase 1: train head only (base frozen) ----
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=lr_head),
        loss="categorical_crossentropy",
        metrics=["accuracy"],
    )
    callbacks_head = [
        keras.callbacks.EarlyStopping(
            monitor="val_loss", patience=6, restore_best_weights=True, verbose=1
        ),
        keras.callbacks.ModelCheckpoint(
            str(best_path), monitor="val_accuracy", save_best_only=True, verbose=1
        ),
        keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss", factor=0.5, patience=3, min_lr=1e-6, verbose=1
        ),
    ]
    print("\n=== Phase 1: head-only training (base frozen) ===")
    hist1 = model.fit(
        X_train, y_train,
        batch_size=batch_size,
        epochs=epochs_head,
        validation_data=(X_val, y_val),
        class_weight=weights,
        callbacks=callbacks_head,
        verbose=1,
    )

    # ---- Phase 2: fine-tune top blocks with low LR (optional) ----
    hist2 = None
    if epochs_finetune > 0:
        set_finetunable(base, from_block=finetune_from)
        model.compile(
            optimizer=keras.optimizers.Adam(learning_rate=lr_finetune),
            loss="categorical_crossentropy",
            metrics=["accuracy"],
        )
        callbacks_finetune = [
            keras.callbacks.EarlyStopping(
                monitor="val_loss", patience=8, restore_best_weights=True, verbose=1
            ),
            keras.callbacks.ModelCheckpoint(
                str(best_path), monitor="val_accuracy", save_best_only=True, verbose=1
            ),
            keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=3, min_lr=1e-7, verbose=1
            ),
        ]
        print("\n=== Phase 2: fine-tuning base top layers ===")
        hist2 = model.fit(
            X_train, y_train,
            batch_size=batch_size,
            epochs=epochs_finetune,
            validation_data=(X_val, y_val),
            class_weight=weights,
            callbacks=callbacks_finetune,
            verbose=1,
        )
    else:
        print("\n[skip] Phase 2 (--epochs-finetune 0): keeping the frozen base.")

    # Rebuild a combined history for plotting.
    combined = hist1.history
    if hist2 is not None:
        combined = {k: hist1.history[k] + hist2.history[k] for k in hist1.history}
    class CombinedHistory:
        history = combined
    plot_history(CombinedHistory(), PLOTS_DIR / "efficientnet_b0_training_history.png")

    test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
    print(f"\nTest loss: {test_loss:.4f} | Test accuracy: {test_acc:.4f}")

    model.save(best_path)
    print(f"[ok] model saved to {best_path}")

    meta = {
        "model": "efficientnet_b0",
        "input_shape": list(INPUT_SHAPE),
        "classes": class_names,
        "lr_head": lr_head,
        "lr_finetune": lr_finetune,
        "finetune_from": finetune_from,
        "target_val_acc": TARGET_VAL_ACC,
        "best_val_acc": float(max(combined["val_accuracy"])),
        "test_accuracy": float(test_acc),
        "test_loss": float(test_loss),
    }
    meta_path = SAVED_MODELS_DIR / "efficientnet_b0_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[ok] metadata written to {meta_path}")

    check_target(float(max(combined["val_accuracy"])), meta)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--processed-dir", default=str(BACKEND_ROOT / "data" / "processed"))
    parser.add_argument("--epochs-head", type=int, default=12)
    parser.add_argument("--epochs-finetune", type=int, default=20,
                        help="0 to skip the fine-tune phase (faster on CPU)")
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr-head", type=float, default=1e-3)
    parser.add_argument("--lr-finetune", type=float, default=1e-5)
    parser.add_argument("--augment-variants", type=int, default=2)
    parser.add_argument("--finetune-from", default="block6",
                        help="unfreeze base layers from this block onward")
    args = parser.parse_args()

    train(
        args.processed_dir, args.epochs_head, args.epochs_finetune,
        args.batch_size, args.lr_head, args.lr_finetune,
        args.augment_variants, args.finetune_from,
    )


if __name__ == "__main__":
    main()
