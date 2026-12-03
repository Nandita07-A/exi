# RoadTrace: from heuristic CV to trained YOLO

RoadTrace ships **two engines** behind one endpoint. This document is the honest description of the
default engine and the exact steps to plug in trained weights.

## 1. What the default engine is

`backend/services/detector.py` runs a deterministic, explainable OpenCV pipeline:

| Stage | Detail |
| --- | --- |
| Validation | extension + MIME sniff + Pillow decode + `MAX_UPLOAD_MB` cap + minimum 240×180 px |
| Normalisation | EXIF transpose, RGB→BGR, long edge scaled to 1000 px |
| Prefilter | `medianBlur` to suppress asphalt speckle before gradient work |
| Pass A — dark defects | CLAHE on grey, local-mean difference, threshold at 20 contrast, morphology open/close, contour filters: area 0.25–30 % of frame, min 34×24 px, solidity ≥ 0.52, extent ≥ 0.42 |
| Pass B — shallow patches | patch-vs-surround texture ratio ≥ 1.9, brightness delta ≥ 18, area 0.6–30 % |
| Fusion | IoU NMS at 0.30, confidence floor 0.45, max 6 boxes |
| Output | normalised `[x, y, w, h]` + pixel box, confidence, texture ratio, contrast; annotated JPEG |

`GET /api/roadtrace/status` and every detection response report:

```json
{
  "engine": "opencv-heuristic",
  "isTrainedModel": false,
  "threshold": 0.45,
  "weights": null,
  "detail": "No trained weights found at …/uploads/models/roadtrace_yolov8.pt."
}
```

**Do not present this as a trained detector.** It is real inference on the uploaded pixels, but the
rules are hand-designed. Accuracy claims only apply once trained weights are installed and evaluated.

## 2. Installing trained weights

### 2.1 Requirements

- Python ≥ 3.10 (this repo's venv works)
- ~2 GB disk for PyTorch CPU wheels, or a CUDA build for GPU inference
- A YOLOv8 detection checkpoint fine-tuned on potholes (single class `pothole`)

### 2.2 Install

```bash
cd /home/user/exi
.venv/bin/pip install ultralytics
```

`backend/requirements.txt` keeps `ultralytics` commented so the demo install stays small; the loader
already imports it lazily.

### 2.3 Add weights

```bash
mkdir -p backend/uploads/models
# copy or export your checkpoint here:
cp /path/to/best.pt backend/uploads/models/roadtrace_yolov8.pt
```

or point at any path:

```bash
echo "ROADTRACE_YOLO_WEIGHTS=/absolute/path/to/road-potholes.pt" >> .env
```

Optional confidence override (defaults to 0.35 for YOLO, 0.45 for heuristics):

```bash
echo "ROADTRACE_CONFIDENCE=0.4" >> .env
```

Restart the API. The loader validates the file, instantiates `ultralytics.YOLO`, and prefers it for
every `/api/roadtrace/detect` call. If loading fails, it logs the reason and falls back to OpenCV —
the API never pretends a model ran.

### 2.4 Verify

```bash
curl -s http://localhost:8000/api/roadtrace/status | python3 -m json.tool
```

Expected once weights load:

```json
{ "engine": "yolov8", "isTrainedModel": true, "weights": "…/roadtrace_yolov8.pt", "threshold": 0.35 }
```

Then upload `docs/fixtures/sample-pothole.jpg` through `/roadtrace` and confirm the badge switched to
`yolov8` and the annotated output matches the boxes.

## 3. Training your own checkpoint (optional)

A minimal reproducible recipe for a single-class detector:

1. Collect ~2,000 pothole images across lighting conditions; label with bounding boxes in YOLO format.
2. Split 80/10/10 train/val/test, keep a held-out set from a different city or month to test generalisation.
3. Train:
   ```bash
   yolo detect train model=yolov8n.pt data=potholes.yaml imgsz=640 epochs=80 patience=15
   ```
4. Export `best.pt` to `backend/uploads/models/roadtrace_yolov8.pt`.
5. Record precision/recall/mAP@50 on the held-out split and publish it next to the demo. Do not quote
   training-set metrics as field accuracy.

## 4. Why keep the heuristic engine?

- Zero-download demo: the hackathon sandbox has no PyTorch or weights, and judges should not wait on a
  2 GB install.
- Explainability: contrast/solidity/extent thresholds are inspectable in one file.
- Graceful degradation: if trained weights are missing or corrupt, the product still detects defects.

Both engines share the same response contract, so the UI, database schema and demo flow are unchanged.
