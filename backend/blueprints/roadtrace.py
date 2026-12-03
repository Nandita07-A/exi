import hashlib
import io
import uuid
from datetime import datetime
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from PIL import Image as PILImage

from config import Config
from data import bengaluru as geo
from extensions import db
from models import Complaint, Notification, PotholeDetection, UploadedImage, utcnow
from security import (auth_required, current_user, error_response, log_activity,
                      optional_auth)
from services.detector import run_inference, yolo_status

roadtrace_bp = Blueprint("roadtrace", __name__)

ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp"}
MAX_DIMENSION = 4000


@roadtrace_bp.get("/roadtrace/status")
def status():
    state = yolo_status()
    return jsonify({
        "engine": "yolo" if state["available"] else "opencv-heuristic",
        "trainedModelAvailable": state["available"],
        "detail": state["detail"],
        "threshold": Config.ROADTRACE_CONFIDENCE,
        "pipeline": "YOLO (optional) → OpenCV CLAHE + adaptive threshold + black-hat + contour analysis",
        "install": {
            "weights": "Place trained road-damage weights at backend/uploads/models/roadtrace_yolov8.pt "
                       "or set ROADTRACE_YOLO_WEIGHTS=/abs/path/best.pt",
            "package": "pip install ultralytics  (GPU optional; CPU inference supported)",
            "env": "ROADTRACE_CONFIDENCE=0.35",
            "note": "Without weights the API reports the OpenCV engine with is_trained_model=false — "
                    "it never presents heuristic output as YOLO inference.",
        },
        "limits": {"maxUploadMb": Config.MAX_UPLOAD_MB, "formats": sorted(ALLOWED_MIME)},
    })


def _validate_and_store(file_storage, user_id: int) -> tuple[UploadedImage, bytes]:
    mime = (file_storage.mimetype or "").lower()
    suffix = Path(file_storage.filename or "").suffix.lower()
    if mime not in ALLOWED_MIME or suffix not in ALLOWED_EXT:
        raise ValueError("Only JPG, PNG or WebP road images are accepted")

    raw = file_storage.read()
    if not raw:
        raise ValueError("The uploaded file is empty")
    if len(raw) > Config.MAX_CONTENT_LENGTH:
        raise ValueError(f"Image exceeds the {Config.MAX_UPLOAD_MB} MB limit")

    try:
        probe = PILImage.open(io.BytesIO(raw))
        probe.verify()
        probe = PILImage.open(io.BytesIO(raw))
        width, height = probe.size
    except Exception as exc:
        raise ValueError("File is not a valid image") from exc
    if width * height > MAX_DIMENSION * MAX_DIMENSION:
        raise ValueError("Image resolution is too large (max 4000×4000)")
    if width < 160 or height < 120:
        raise ValueError("Image is too small to analyse (min 160×120)")

    Config.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"road-{uuid.uuid4().hex}{suffix}"
    (Config.UPLOAD_DIR / filename).write_bytes(raw)

    image = UploadedImage(
        filename=filename, original_name=(file_storage.filename or "road.jpg")[:255],
        mime=mime, size_bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(),
        width=width, height=height, uploaded_by=user_id,
    )
    db.session.add(image)
    db.session.flush()
    return image, raw


def _new_detection_ref() -> str:
    return f"RT-{datetime.now().strftime('%y')}-{uuid.uuid4().hex[:6].upper()}"


@roadtrace_bp.post("/roadtrace/detect")
@auth_required
def detect():
    user = current_user()
    if "image" not in request.files:
        return error_response("Attach a road image to analyse", 422, {"image": "No file received."})
    try:
        image, raw = _validate_and_store(request.files["image"], user.id)
    except ValueError as exc:
        return error_response(str(exc), 422, {"image": str(exc)})

    try:
        result = run_inference(raw)
    except ValueError as exc:
        db.session.rollback()
        return error_response(str(exc), 422)

    lat = request.form.get("lat") or request.args.get("lat")
    lng = request.form.get("lng") or request.args.get("lng")
    address = (request.form.get("address") or "").strip()[:255] or None
    try:
        lat = float(lat) if lat not in (None, "") else geo.CITY["center"]["lat"]
        lng = float(lng) if lng not in (None, "") else geo.CITY["center"]["lng"]
    except ValueError:
        lat, lng = geo.CITY["center"]["lat"], geo.CITY["center"]["lng"]

    annotated_name = None
    if result["annotatedJpeg"]:
        annotated_name = f"annotated-{uuid.uuid4().hex}.jpg"
        (Config.UPLOAD_DIR / annotated_name).write_bytes(result["annotatedJpeg"])
        image.annotated_filename = annotated_name

    detection = PotholeDetection(
        ref=_new_detection_ref(), user_id=user.id, image_id=image.id,
        engine=result["engine"], model_version=result["modelVersion"],
        is_trained_model=result["isTrainedModel"], pothole_count=result["potholeCount"],
        max_confidence=result["maxConfidence"], severity=result["severity"],
        detections_json=__import__("json").dumps(result["detections"]),
        lat=lat, lng=lng, address=address, processing_ms=result["processingMs"],
    )
    db.session.add(detection)
    log_activity("roadtrace.inference", "detection", None,
                 f"{result['engine']} · {result['potholeCount']} defect(s) · {result['processingMs']} ms")
    db.session.commit()
    detection_id = detection.id

    return jsonify({
        "detection": detection.to_dict(),
        "engine": result["engine"],
        "engineDetail": result["engineDetail"],
        "isTrainedModel": result["isTrainedModel"],
        "threshold": result["threshold"],
        "image": image.to_dict(),
        "imageMeta": result["image"],
        "confidenceAvg": result["confidenceAvg"],
        "severity": result["severity"],
        "processingMs": result["processingMs"],
        "notice": "Detections come from the active inference engine. "
                  "Heuristic OpenCV output is not a trained-model prediction.",
    }), 201


@roadtrace_bp.get("/roadtrace/history")
@auth_required
def history():
    user = current_user()
    query = PotholeDetection.query
    if user.role_name == "citizen":
        query = query.filter(PotholeDetection.user_id == user.id)
    limit = min(int(request.args.get("limit", 20)), 60)
    rows = query.order_by(PotholeDetection.created_at.desc()).limit(limit).all()
    return jsonify({"items": [r.to_dict() for r in rows], "total": query.count()})


@roadtrace_bp.post("/roadtrace/detections/<int:detection_id>/complaint")
@auth_required
def create_complaint(detection_id):
    from blueprints.complaints import new_ref
    user = current_user()
    detection = db.session.get(PotholeDetection, detection_id)
    if not detection:
        return error_response("Detection not found", 404)
    if detection.user_id != user.id and user.role_name == "citizen":
        return error_response("Not your detection", 403)
    if detection.complaint_id:
        return jsonify(db.session.get(Complaint, detection.complaint_id).to_dict(detail=True)), 200

    data = request.get_json(silent=True) or {}
    severity = detection.severity if detection.severity in geo.SLA_HOURS else "high"
    count = detection.pothole_count
    title = (data.get("title") or f"Road damage detected ({count} pothole{'s' if count != 1 else ''})")[:180]
    description = (data.get("description") or
                   f"RoadTrace {detection.engine} inference flagged {count} road defect(s) with "
                   f"peak confidence {round(detection.max_confidence * 100)}%. "
                   f"Auto-filed from detection {detection.ref} for field verification.")[:4000]
    complaint = Complaint(
        ref=new_ref(), user_id=detection.user_id or user.id, category="pothole",
        title=title, description=description,
        lat=detection.lat or geo.CITY["center"]["lat"], lng=detection.lng or geo.CITY["center"]["lng"],
        address=(data.get("address") or detection.address or "Location from RoadTrace upload")[:255],
        ward=(data.get("ward") if data.get("ward") in {w["name"] for w in geo.WARDS} else None),
        severity=severity, status="submitted",
        priority={"critical": 1, "high": 2, "medium": 3, "low": 4}[severity],
        department=geo.DEPARTMENTS["pothole"], sla_hours=geo.SLA_HOURS[severity],
        image_id=detection.image_id, detection_id=detection.id,
        image_url=detection.image.url() if detection.image else None,
    )
    if not complaint.ward:
        from blueprints.complaints import haversine_km
        complaint.ward = min(geo.WARDS, key=lambda w: haversine_km(complaint.lat, complaint.lng, w["lat"], w["lng"]))["name"]
    db.session.add(complaint)
    db.session.flush()
    detection.complaint_id = complaint.id
    db.session.add(Notification(
        user_id=complaint.user_id, title=f"{complaint.ref} filed from RoadTrace",
        message=f"AI-assisted road damage report created with {count} detection(s). Ward team notified.",
        level="success", link=f"/complaints/{complaint.id}",
    ))
    log_activity("complaint.created", "complaint", complaint.id,
                 f"{complaint.ref} auto-filed from detection {detection.ref}")
    db.session.commit()
    return jsonify(complaint.to_dict(detail=True)), 201


@roadtrace_bp.get("/roadtrace/detections/<int:detection_id>")
@auth_required
def detection_detail(detection_id):
    detection = db.session.get(PotholeDetection, detection_id)
    if not detection:
        return error_response("Detection not found", 404)
    return jsonify(detection.to_dict())
