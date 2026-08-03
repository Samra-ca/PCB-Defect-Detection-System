"""Grad-CAM explainability heatmaps.

Computes Grad-CAM on the last convolutional layer of the trained
EfficientNetB0 model, overlays the heatmap on the original image, and
    saves the result to ``static/heatmaps/`` for the app to display.

Returns ``(save_path, cam, class_idx)``:
    save_path : str   path of the saved overlay PNG
    cam       : np.ndarray  (H, W) float32 heatmap in [0, 1]
    class_idx : int   predicted class index the heatmap explains
"""

import time
from pathlib import Path

import cv2
import numpy as np
import tensorflow as tf
from tensorflow import keras

from services.preprocessing import preprocess, preprocess_image

BACKEND_ROOT = Path(__file__).resolve().parents[1]
HEATMAPS_DIR = BACKEND_ROOT / "static" / "heatmaps"


def _contains_conv(container) -> bool:
    """True if a (sub)model contains a convolutional layer anywhere."""
    return any(
        type(layer).__name__ in ("Conv2D", "DepthwiseConv2D", "SeparableConv2D", "Conv1D")
        or (hasattr(layer, "layers") and len(layer.layers) > 0 and _contains_conv(layer))
        for layer in container.layers
    )


def _build_grad_model(model: keras.Model):
    """Build (inputs -> [last_conv_output, predictions]).

    Picks the last convolutional feature map anywhere in the model,
    robust to three shapes:

      - a nested base submodel whose top-level output is 4D
        (EfficientNetB0, include_top=False, no pooling): the base itself
        is the last 4D block; dig inside for its final feature map and
        compose via an inner model;
      - a nested base whose top-level output is pooled to 2D
        (EfficientNetB0 + pooling='avg'): still dig inside for the last
        4D conv feature map (otherwise Grad-CAM would degrade to the
        rescaled input pixels);
      - a plain conv stack (custom CNN): the last 4D-output conv layer
        is the feature map itself.
    """
    blob_index = None
    blob = None
    for i, layer in enumerate(model.layers):
        if not hasattr(layer, "output"):
            continue
        is_nested_base = (
            hasattr(layer, "layers") and len(layer.layers) > 0 and _contains_conv(layer)
        )
        is_conv_4d = layer.output.ndim == 4 and type(layer).__name__ in (
            "Conv2D", "DepthwiseConv2D", "SeparableConv2D",
        )
        if is_nested_base or is_conv_4d:
            blob_index = i
            blob = layer
    if blob is None:
        raise ValueError("Model has no convolutional block for Grad-CAM")

    inputs = keras.Input(shape=model.input_shape[1:])
    x = inputs
    for layer in model.layers[:blob_index]:
        if isinstance(layer, keras.layers.InputLayer):
            continue
        x = layer(x)

    if hasattr(blob, "layers") and len(blob.layers) > 0:
        # Nested base: pick its last 4D feature map, shared weights.
        feat_layer = None
        for layer in reversed(blob.layers):
            if hasattr(layer, "output") and layer.output.ndim == 4:
                feat_layer = layer
                break
        if feat_layer is None:
            raise ValueError("No 4D feature layer found in base block")
        inner = keras.Model(blob.input, [feat_layer.output, blob.output])
        conv_feat, y = inner(x)
    else:
        # Plain conv stack: the blob output itself is the feature map.
        y = blob(x)
        conv_feat = y

    for layer in model.layers[blob_index + 1:]:
        y = layer(y)
    return keras.Model(inputs, [conv_feat, y])


def generate_heatmap(
    image,
    model=None,
    save_path=None,
    class_idx: int | None = None,
    alpha: float = 0.4,
) -> tuple[str, np.ndarray, int]:
    """Generate and save a Grad-CAM heatmap overlay for ``image``.

    Parameters
    ----------
    image : str | Path | np.ndarray
        PCB image (path or BGR/RGB array).
    model : keras.Model | None
        Trained model. Defaults to EfficientNetB0 if not provided.
    save_path : str | Path | None
        Output PNG path; defaults to a timestamped file in
        ``static/heatmaps/``.
    class_idx : int | None
        Class to explain; defaults to the top predicted class.
    alpha : float
        Heatmap overlay opacity (0 = original, 1 = heatmap only).
    """
    if model is None:
        # Deferred import avoids a circular dependency (inference -> gradcam).
        from services.inference import load_model

        model = load_model()

    if isinstance(image, (str, Path)):
        x = preprocess(str(image))
    else:
        x = preprocess_image(image)
    x_batch = np.expand_dims(x, axis=0)

    grad_model = _build_grad_model(model)

    with tf.GradientTape() as tape:
        conv_out, preds = grad_model(x_batch, training=False)
        if class_idx is None:
            class_idx = int(tf.argmax(preds[0]).numpy())
        score = preds[0, class_idx]

    grads = tape.gradient(score, conv_out)
    channel_weights = tf.reduce_mean(grads, axis=(0, 1))  # per-channel importance

    cam = tf.reduce_sum(conv_out[0] * channel_weights, axis=-1)
    cam = tf.nn.relu(cam).numpy()
    cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)

    h, w = x.shape[:2]
    cam_resized = cv2.resize(cam, (w, h))

    heatmap_uint = np.uint8(255 * cam_resized)
    heatmap_colored = cv2.applyColorMap(heatmap_uint, cv2.COLORMAP_JET)
    original_bgr = np.uint8(255 * x[:, :, ::-1])  # RGB [0,1] -> BGR uint8
    overlay = cv2.addWeighted(heatmap_colored, alpha, original_bgr, 1.0 - alpha, 0)

    if save_path is None:
        HEATMAPS_DIR.mkdir(parents=True, exist_ok=True)
        save_path = HEATMAPS_DIR / f"gradcam_{int(time.time())}.png"
    save_path = Path(save_path)
    save_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(save_path), overlay)

    return str(save_path), cam_resized, class_idx
