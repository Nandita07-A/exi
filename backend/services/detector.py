"""RoadTrace — road damage (pothole) inference.

Two engines, selected at runtime and reported honestly to the client:

1. `yolo`  — a trained YOLO detector, used only when real weights are present
   (`ROADTRACE_YOLO_WEIGHTS` or backend/uploads/models/roadtrace_yolov8.pt)
   **and** `ultralytics` is installed. Nothing is fabricated: if the model
   cannot be loaded we fall back to engine (2) and say so.

2. `opencv-heuristic` — a real classical computer-vision pipeline. It segments
   dark, concave, high-texture road regions with CLAHE, adaptive thresholding,
   morphological black-hat filtering and contour analysis. It is NOT a trained
   neural network; the API reports `is_trained_model: false` so the UI never
   presents it as YOLO output.

Both engines return normalised boxes and per-box confidence in [0, 1].
"""
from __future__ import annotations

import math
import time
from pathlib import Path

import cv2
import numpy as np

from config import Config

YOLO_WEIGHTS = Path(Config.ROADTRACE_YOLO_WEIGHTS) if Config.ROADTRACE_YOLO_WEIGHTS else (Config.UPLOAD_DIR / "models" / "roadtrace_yolov8.pt")

_yolo_bundle = None
_yolo_state = {"checked": False, "available": False, "detail": "not checked"}


def yolo_status() -> dict:
    """Probe (once) for a usable trained YOLO model."""
    global _yolo_bundle
    if _yolo_state["checked"]:
        return _yolo_state

    _yolo_state["checked"] = True
    if not YOLO_WEIGHTS.exists():
        _yolo_state.update(available=False, detail=f"No trained weights found at {YOLO_WEIGHTS}.")
        return _yolo_state
    try:
        from ultralytics import YOLO  # type: ignore

        _yolo_bundle = YOLO(str(YOLO_WEIGHTS))
        names = set(str(n).lower() for n in getattr(_yolo_bundle, "names", {}).values())
        road = {"pothole", "road_damage", "crack", "damage", "d40"}
        if names and not (names & road):
            _yolo_state.update(available=False, detail=f"Model loaded but classes {sorted(names)} are not road-damage classes.")
            return _yolo_state
        _yolo_state.update(available=True, detail=f"Trained YOLO weights loaded from {YOLO_WEIGHTS.name}.")
    except Exception as exc:  # pragma: no cover - depends on optional install
        _yolo_state.update(available=False, detail=f"ultralytics/YOLO unavailable: {exc}")
    return _yolo_state


def _severity(max_conf: float, count: int, area_ratio: float) -> str:
    if count >= 4 or max_conf >= 0.82 or area_ratio > 0.16:
        return "critical"
    if count >= 3 or max_conf >= 0.68 or area_ratio > 0.09:
        return "high"
    if count >= 1 and max_conf >= 0.45:
        return "medium"
    return "low"


def _annotate(image: np.ndarray, detections: list[dict]) -> np.ndarray:
    out = image.copy()
    h, w = out.shape[:2]
    thickness = max(2, int(round(min(w, h) / 320)))
    for det in detections:
        x1 = int(det["x"] * w); y1 = int(det["y"] * h)
        x2 = int((det["x"] + det["w"]) * w); y2 = int((det["y"] + det["h"]) * h)
        conf = det["confidence"]
        color = (0, 212, 255) if conf >= 0.6 else (35, 166, 245)
        cv2.rectangle(out, (x1, y1), (x2, y2), color, thickness)
        label = f"pothole {conf*100:.0f}%"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        cv2.rectangle(out, (x1, max(0, y1 - th - 10)), (x1 + tw + 10, y1), color, -1)
        cv2.putText(out, label, (x1 + 5, max(12, y1 - 7)), cv2.FONT_HERSHEY_SIMPLEX, 0.5,
                    (8, 13, 24), 1, cv2.LINE_AA)
    return out


def _opencv_detect(image: np.ndarray) -> list[dict]:
    """Two-signal classical CV detection.

    A) Dark-defect pass — median smoothing removes asphalt gravel texture, then a
       Gaussian local-mean difference isolates regions darker than their surround.
       Catches dry, shadowed, gravelly potholes.
    B) Enclosed-patch pass — Canny edges are closed morphologically; interior
       regions whose texture energy is far lower than the surrounding asphalt are
       flagged. Catches water-filled or smooth pits bounded by a crack rim.

    Output is a heuristic score, not a calibrated probability, and the caller
    always reports `is_trained_model: false` for this engine.
    """
    h, w = image.shape[:2]
    scale = 1000.0 / max(h, w) if max(h, w) > 1000 else 1.0
    work = cv2.resize(image, (int(w * scale), int(h * scale))) if scale < 1 else image.copy()
    wh, ww = work.shape[:2]
    frame_area = float(wh * ww)

    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
    mk = min(21, (min(wh, ww) // 12) | 1)
    smooth = cv2.medianBlur(gray, max(3, mk))
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(smooth)
    sigma = max(14.0, min(wh, ww) / 6.0)
    local_mean = cv2.GaussianBlur(clahe.astype(np.float32), (0, 0), sigma)
    diff = local_mean - clahe.astype(np.float32)

    # Texture energy is measured on the *un-smoothed* image so crack rims and
    # asphalt grain survive; smoothing is only used for the darkness pass.
    sharp = cv2.GaussianBlur(gray, (5, 5), 0)
    clahe_sharp = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(sharp)
    lap = np.abs(cv2.Laplacian(clahe_sharp, cv2.CV_32F, ksize=3))
    tex = cv2.GaussianBlur(lap, (0, 0), 3)

    def borders(x, y, bw, bh):
        return x <= 1 or y <= 1 or x + bw >= ww - 1 or y + bh >= wh - 1

    def ring_medians(x, y, bw, bh, pad_ratio=0.3):
        pad = int(max(bw, bh) * pad_ratio) + 6
        x1, y1 = max(0, x - pad), max(0, y - pad)
        x2, y2 = min(ww, x + bw + pad), min(wh, y + bh + pad)
        inner_gray = gray[y:y + bh, x:x + bw]
        ring_gray = gray[y1:y2, x1:x2]
        inner_tex = tex[y:y + bh, x:x + bw]
        ring_tex = tex[y1:y2, x1:x2]
        if inner_gray.size == 0 or ring_gray.size <= inner_gray.size:
            return None
        return (float(np.median(inner_gray)), float(np.median(ring_gray)),
                float(np.median(inner_tex)), float(np.median(ring_tex)))

    candidates: list[dict] = []

    # ── A: dark defects ────────────────────────────────────────────────────
    thr = max(16.0, min(38.0, float(np.percentile(diff, 72))))
    mask = (diff > thr).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN,
                            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    close_k = 13 if min(wh, ww) < 700 else 17
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE,
                            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_k, close_k)))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for cnt in contours:
        area = cv2.contourArea(cnt)
        ratio = area / frame_area
        x, y, bw, bh = cv2.boundingRect(cnt)
        if not (0.0025 <= ratio <= 0.30 and bw >= 34 and bh >= 24):
            continue
        if borders(x, y, bw, bh):
            continue
        hull_area = cv2.contourArea(cv2.convexHull(cnt)) or 1.0
        solidity = area / hull_area
        extent = area / float(bw * bh)
        aspect = bw / max(1.0, bh)
        if solidity < 0.52 or extent < 0.42 or not (0.35 <= aspect <= 4.6):
            continue
        med = ring_medians(x, y, bw, bh)
        if not med:
            continue
        inner_gray, ring_gray, _, _ = med
        contrast = ring_gray - inner_gray
        if contrast < 20:
            continue
        inner = gray[y:y + bh, x:x + bw]
        edge_density = np.count_nonzero(cv2.Canny(inner, 60, 160)) / max(1, inner.size)
        conf = (0.42 * min(1.0, contrast / 55.0)
                + 0.22 * min(1.0, edge_density / 0.16)
                + 0.16 * min(1.0, solidity)
                + 0.12 * min(1.0, ratio / 0.05)
                + 0.08 * min(1.0, extent / 0.7))
        candidates.append({
            "x": x, "y": y, "w": bw, "h": bh, "area": ratio, "confidence": conf,
            "kind": "dark-defect", "textureRatio": 0.0,
            "contrast": round(contrast, 1), "edgeDensity": round(edge_density, 3),
        })

    # ── B: enclosed anomalous patches ─────────────────────────────────────
    edges = cv2.Canny(clahe_sharp, 55, 150)
    edges = cv2.dilate(edges, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=1)
    edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE,
                             cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)), iterations=2)
    contours, hierarchy = cv2.findContours(edges, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    if hierarchy is not None:
        hierarchy = hierarchy[0]
        for idx, cnt in enumerate(contours):
            if hierarchy[idx][3] == -1:  # only enclosed holes, not the outer edge network
                continue
            area = cv2.contourArea(cnt)
            ratio = area / frame_area
            x, y, bw, bh = cv2.boundingRect(cnt)
            if not (0.006 <= ratio <= 0.30 and bw >= 45 and bh >= 28):
                continue
            if borders(x, y, bw, bh):
                continue
            hull_area = cv2.contourArea(cv2.convexHull(cnt)) or 1.0
            solidity = area / hull_area
            aspect = bw / max(1.0, bh)
            if solidity < 0.55 or not (0.35 <= aspect <= 4.6):
                continue
            med = ring_medians(x, y, bw, bh)
            if not med:
                continue
            inner_gray, ring_gray, inner_tex, ring_tex = med
            texture_ratio = ring_tex / max(1e-3, inner_tex)
            brightness_delta = abs(inner_gray - ring_gray)
            if texture_ratio < 1.9 or brightness_delta < 18:
                continue
            conf = (0.34 * min(1.0, (texture_ratio - 1.0) / 3.0)
                    + 0.26 * min(1.0, brightness_delta / 70.0)
                    + 0.20 * min(1.0, solidity)
                    + 0.12 * min(1.0, ratio / 0.12)
                    + 0.08 * min(1.0, ring_tex / 50.0))
            candidates.append({
                "x": x, "y": y, "w": bw, "h": bh, "area": ratio, "confidence": conf,
                "kind": "surface-patch", "textureRatio": round(texture_ratio, 2),
                "contrast": round(brightness_delta, 1), "edgeDensity": 0.0,
            })

    # ── Rank, NMS, normalise ──────────────────────────────────────────────
    candidates.sort(key=lambda d: d["confidence"], reverse=True)
    kept: list[dict] = []
    for det in candidates:
        if det["confidence"] < 0.45:
            continue
        normalised = {
            "x": round(det["x"] / ww, 5), "y": round(det["y"] / wh, 5),
            "w": round(det["w"] / ww, 5), "h": round(det["h"] / wh, 5),
            "confidence": round(min(0.96, det["confidence"]), 4),
            "areaRatio": round(det["area"], 4), "label": "pothole",
            "signal": det["kind"], "textureRatio": det["textureRatio"],
            "contrast": det["contrast"],
            "pixel": {"x": int(det["x"] / scale), "y": int(det["y"] / scale),
                      "w": int(det["w"] / scale), "h": int(det["h"] / scale)},
        }
        if all(_iou(normalised, k) < 0.30 for k in kept):
            kept.append(normalised)
        if len(kept) >= 6:
            break
    return kept


def _iou(a: dict, b: dict) -> float:
    ax2, ay2 = a["x"] + a["w"], a["y"] + a["h"]
    bx2, by2 = b["x"] + b["w"], b["y"] + b["h"]
    ix = max(0.0, min(ax2, bx2) - max(a["x"], b["x"]))
    iy = max(0.0, min(ay2, by2) - max(a["y"], b["y"]))
    inter = ix * iy
    union = a["w"] * a["h"] + b["w"] * b["h"] - inter
    return inter / union if union > 0 else 0.0


def _yolo_detect(image: np.ndarray) -> list[dict]:
    from ultralytics import YOLO  # noqa: F401

    model = _yolo_bundle or YOLO(str(YOLO_WEIGHTS))
    h, w = image.shape[:2]
    results = model.predict(image, conf=Config.ROADTRACE_CONFIDENCE, verbose=False)
    out: list[dict] = []
    for result in results:
        names = getattr(result, "names", {})
        for box in result.boxes:
            x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
            cls = int(box.cls[0]) if box.cls is not None else 0
            label = str(names.get(cls, "pothole")).lower()
            conf = float(box.conf[0]) if box.conf is not None else 0.0
            out.append({
                "x": round(x1 / w, 5), "y": round(y1 / h, 5),
                "w": round((x2 - x1) / w, 5), "h": round((y2 - y1) / h, 5),
                "confidence": round(conf, 4),
                "areaRatio": round(((x2 - x1) * (y2 - y1)) / (w * h), 4),
                "label": label,
                "pixel": {"x": int(x1), "y": int(y1), "w": int(x2 - x1), "h": int(y2 - y1)},
            })
    out.sort(key=lambda d: d["confidence"], reverse=True)
    return out[:20]


def run_inference(image_bytes: bytes) -> dict:
    """Decode an uploaded road image and return a full inference result."""
    started = time.perf_counter()
    buf = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("File could not be decoded as an image")

    status = yolo_status()
    engine = "yolo"
    model_version = YOLO_WEIGHTS.name
    is_trained = True
    try:
        if status["available"]:
            detections = _yolo_detect(image)
        else:
            raise RuntimeError("yolo-unavailable")
    except Exception:
        engine = "opencv-heuristic"
        model_version = "roadtrace-cv/1.2"
        is_trained = False
        detections = _opencv_detect(image)

    annotated = _annotate(image, detections)
    ok, encoded = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    if not ok:
        encoded = None

    h, w = image.shape[:2]
    max_conf = max((d["confidence"] for d in detections), default=0.0)
    total_area = sum(d["areaRatio"] for d in detections)
    confidence_avg = round(sum(d["confidence"] for d in detections) / len(detections), 4) if detections else 0.0

    return {
        "engine": engine,
        "modelVersion": model_version,
        "isTrainedModel": is_trained,
        "engineDetail": status["detail"] if not is_trained else "Trained YOLO road-damage model.",
        "detections": detections,
        "potholeCount": len(detections),
        "maxConfidence": round(max_conf, 4),
        "confidenceAvg": confidence_avg,
        "severity": _severity(max_conf, len(detections), total_area),
        "image": {"width": w, "height": h},
        "annotatedJpeg": encoded.tobytes() if encoded is not None else None,
        "processingMs": int((time.perf_counter() - started) * 1000),
        "threshold": Config.ROADTRACE_CONFIDENCE,
    }
