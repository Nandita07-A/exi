import math
import random
import string
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy import or_, select

from data import bengaluru as geo
from extensions import db
from models import (ActivityLog, Complaint, Notification, UploadedImage, User,
                    WasteReport, utcnow)
from security import (auth_required, current_user, error_response, log_activity,
                      optional_auth, roles_required)

complaints_bp = Blueprint("complaints", __name__)

OPEN_STATUSES = ("submitted", "verified", "assigned", "in_progress")
VALID_STATUS = ("submitted", "verified", "assigned", "in_progress", "resolved", "rejected")
ALLOWED_TRANSITIONS = {
    "submitted": {"verified", "assigned", "rejected", "in_progress"},
    "verified": {"assigned", "in_progress", "rejected", "resolved"},
    "assigned": {"in_progress", "resolved", "rejected", "verified"},
    "in_progress": {"resolved", "assigned", "rejected"},
    "resolved": {"in_progress"},
    "rejected": {"verified", "submitted"},
}
CATEGORY_KEYS = {c["key"] for c in geo.COMPLAINT_TYPES}


def new_ref(prefix: str = "UBX") -> str:
    for _ in range(20):
        ref = f"{prefix}-{datetime.now().strftime('%y')}-{random.randint(1000, 9999)}"
        if not db.session.execute(select(Complaint.id).where(Complaint.ref == ref)).first():
            return ref
    return f"{prefix}-{datetime.now().strftime('%y')}-{int(datetime.now().timestamp()) % 100000}"


def haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


@complaints_bp.get("/complaints/meta")
def meta():
    depts = sorted(set(geo.DEPARTMENTS.values()))
    return jsonify({
        "categories": geo.COMPLAINT_TYPES,
        "wards": [w["name"] for w in geo.WARDS],
        "departments": depts,
        "statuses": VALID_STATUS,
        "severities": ["low", "medium", "high", "critical"],
        "slaHours": geo.SLA_HOURS,
    })


@complaints_bp.get("/complaints")
@optional_auth
def list_complaints():
    q = Complaint.query
    user = g.get("current_user")
    status = request.args.get("status")
    category = request.args.get("category")
    ward = request.args.get("ward")
    severity = request.args.get("severity")
    search = (request.args.get("q") or "").strip()
    mine = request.args.get("mine") in ("1", "true")
    assigned = request.args.get("assigned") in ("1", "true")

    if status and status != "all":
        if status == "open":
            q = q.filter(Complaint.status.in_(OPEN_STATUSES))
        elif status in VALID_STATUS:
            q = q.filter(Complaint.status == status)
    if category and category != "all":
        q = q.filter(Complaint.category == category)
    if ward and ward != "all":
        q = q.filter(Complaint.ward == ward)
    if severity and severity != "all":
        q = q.filter(Complaint.severity == severity)
    if search:
        like = f"%{search}%"
        q = q.filter(or_(Complaint.title.ilike(like), Complaint.ref.ilike(like),
                         Complaint.address.ilike(like), Complaint.ward.ilike(like),
                         Complaint.description.ilike(like)))
    if mine:
        if not user:
            return error_response("Authentication required", 401)
        q = q.filter(Complaint.user_id == user.id)
    if assigned:
        if not user:
            return error_response("Authentication required", 401)
        q = q.filter(Complaint.assigned_to == user.id)

    total = q.count()
    limit = min(int(request.args.get("limit", 25)), 100)
    page = max(int(request.args.get("page", 1)), 1)
    rows = q.order_by(Complaint.created_at.desc()).offset((page - 1) * limit).limit(limit).all()
    return jsonify({
        "items": [c.to_dict(detail=True) for c in rows],
        "total": total, "page": page, "limit": limit,
        "pages": max(1, math.ceil(total / limit)),
    })


@complaints_bp.get("/complaints/nearby")
def nearby():
    try:
        lat = float(request.args["lat"]); lng = float(request.args["lng"])
    except (KeyError, ValueError):
        return error_response("lat and lng are required", 422)
    radius = min(float(request.args.get("radiusKm", 3)), 30)
    limit = min(int(request.args.get("limit", 30)), 100)
    dlat = radius / 111.0
    dlng = radius / (111.0 * max(0.2, math.cos(math.radians(lat))))
    rows = Complaint.query.filter(
        Complaint.lat.between(lat - dlat, lat + dlat),
        Complaint.lng.between(lng - dlng, lng + dlng),
    ).limit(400).all()
    items = []
    for c in rows:
        distance = haversine_km(lat, lng, c.lat, c.lng)
        if distance <= radius:
            data = c.to_dict()
            data["distanceKm"] = round(distance, 2)
            items.append(data)
    items.sort(key=lambda d: d["distanceKm"])
    return jsonify({"items": items[:limit], "center": {"lat": lat, "lng": lng}, "radiusKm": radius})


@complaints_bp.get("/complaints/<int:complaint_id>")
def complaint_detail(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return error_response("Complaint not found", 404)
    data = complaint.to_dict(detail=True)
    data["timeline"] = _timeline(complaint)
    data["nearby"] = [
        {**c.to_dict(), "distanceKm": round(haversine_km(complaint.lat, complaint.lng, c.lat, c.lng), 2)}
        for c in Complaint.query.filter(Complaint.id != complaint.id,
                                        Complaint.category == complaint.category).limit(40).all()
        if haversine_km(complaint.lat, complaint.lng, c.lat, c.lng) <= 3.5
    ][:6]
    return jsonify(data)


def _timeline(complaint: Complaint) -> list[dict]:
    steps = [{"key": "submitted", "label": "Report submitted", "at": complaint.created_at.isoformat(),
              "done": True, "note": f"Reported by {complaint.citizen.name if complaint.citizen else 'citizen'}"}]
    if complaint.status != "submitted":
        steps.append({"key": "verified", "label": "Verified by ward office",
                      "at": complaint.updated_at.isoformat(), "done": True,
                      "note": "Field inspection accepted the report"})
    if complaint.assigned_to or complaint.status in ("assigned", "in_progress", "resolved"):
        steps.append({"key": "assigned", "label": "Assigned to department",
                      "at": complaint.updated_at.isoformat(), "done": True,
                      "note": f"{complaint.department or 'Department'} · {complaint.assignee.name if complaint.assignee else 'queue'}"})
    if complaint.status in ("in_progress", "resolved"):
        steps.append({"key": "in_progress", "label": "Work in progress",
                      "at": complaint.updated_at.isoformat(), "done": True, "note": "Crew on site"})
    if complaint.status == "resolved":
        steps.append({"key": "resolved", "label": "Resolved & closed",
                      "at": complaint.resolved_at.isoformat() if complaint.resolved_at else complaint.updated_at.isoformat(),
                      "done": True, "note": complaint.resolution_note or "Work verified by supervisor"})
    elif complaint.status == "rejected":
        steps.append({"key": "rejected", "label": "Rejected after review",
                      "at": complaint.updated_at.isoformat(), "done": True,
                      "note": complaint.resolution_note or "Not actionable"})
    else:
        steps.append({"key": "resolved", "label": "Awaiting resolution",
                      "at": None, "done": False, "note": "Tracked by command centre"})
    return steps


@complaints_bp.post("/complaints")
@auth_required
def create_complaint():
    user = current_user()
    data = request.get_json(silent=True) or {}
    errors = {}
    category = (data.get("category") or "").strip()
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    if category not in CATEGORY_KEYS:
        errors["category"] = "Choose a valid complaint category."
    if len(title) < 6:
        errors["title"] = "Give the issue a short, clear title (6+ characters)."
    if len(description) < 10:
        errors["description"] = "Describe the issue in at least 10 characters."
    try:
        lat = float(data.get("lat")); lng = float(data.get("lng"))
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise ValueError
    except (TypeError, ValueError):
        errors["location"] = "Drop a pin on the map to set the location."
        lat = lng = 0.0
    if errors:
        return error_response("Please complete the report", 422, errors)

    ward = (data.get("ward") or "").strip()
    if ward not in {w["name"] for w in geo.WARDS}:
        ward = min(geo.WARDS, key=lambda w: haversine_km(lat, lng, w["lat"], w["lng"]))["name"]

    severity = data.get("severity") if data.get("severity") in geo.SLA_HOURS else "medium"
    image_id = data.get("imageId")
    image = db.session.get(UploadedImage, int(image_id)) if image_id else None
    if image_id and not image:
        return error_response("Uploaded image not found", 422)

    complaint = Complaint(
        ref=new_ref(), user_id=user.id, category=category, title=title, description=description,
        lat=lat, lng=lng, address=(data.get("address") or "").strip()[:255] or None,
        ward=ward, severity=severity, status="submitted",
        priority={"critical": 1, "high": 2, "medium": 3, "low": 4}[severity],
        department=geo.DEPARTMENTS.get(category), sla_hours=geo.SLA_HOURS[severity],
        image_url=image.url() if image else None, image_id=image.id if image else None,
        detection_id=int(data["detectionId"]) if data.get("detectionId") else None,
    )
    db.session.add(complaint)
    db.session.flush()

    if category == "garbage":
        db.session.add(WasteReport(
            ref=f"WST-{datetime.now().strftime('%y')}-{complaint.id}", user_id=user.id,
            complaint_id=complaint.id, waste_type=data.get("wasteType", "mixed"),
            severity=severity, lat=lat, lng=lng, ward=ward,
            address=complaint.address, image_url=complaint.image_url,
        ))
    db.session.add(Notification(
        user_id=user.id, title=f"{complaint.ref} received",
        message=f"Your report “{title}” is queued for ward verification.",
        level="info", link=f"/complaints/{complaint.id}",
    ))
    log_activity("complaint.created", "complaint", complaint.id, f"{complaint.ref} · {title[:80]}")
    db.session.commit()
    return jsonify(complaint.to_dict(detail=True)), 201


@complaints_bp.patch("/complaints/<int:complaint_id>")
@auth_required
def update_complaint(complaint_id):
    user = current_user()
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return error_response("Complaint not found", 404)
    is_staff = user.role_name in ("admin", "officer")
    if not is_staff and complaint.user_id != user.id:
        return error_response("You can only edit your own reports", 403)

    data = request.get_json(silent=True) or {}
    changed = []

    if "status" in data:
        if not is_staff:
            return error_response("Only municipal staff can change complaint status", 403)
        new_status = data["status"]
        if new_status not in VALID_STATUS:
            return error_response("Unknown status", 422)
        if new_status != complaint.status and new_status not in ALLOWED_TRANSITIONS.get(complaint.status, set()):
            return error_response(
                f"Cannot move complaint from {complaint.status.replace('_', ' ')} to {new_status.replace('_', ' ')}", 409)
        complaint.status = new_status
        if new_status == "resolved":
            complaint.resolved_at = utcnow()
        elif complaint.resolved_at and new_status != "resolved":
            complaint.resolved_at = None
        changed.append(f"status → {new_status}")
        db.session.add(Notification(
            user_id=complaint.user_id, title=f"{complaint.ref} · {new_status.replace('_', ' ').title()}",
            message=f"Your report “{complaint.title}” is now {new_status.replace('_', ' ')}.",
            level="success" if new_status == "resolved" else "info",
            link=f"/complaints/{complaint.id}",
        ))

    if "assignedTo" in data:
        if not is_staff:
            return error_response("Only municipal staff can assign complaints", 403)
        raw = data["assignedTo"]
        if raw in (None, "", 0):
            complaint.assigned_to = None
            changed.append("unassigned")
        else:
            officer = db.session.get(User, int(raw))
            if not officer or officer.role_name not in ("officer", "admin"):
                return error_response("Assignee must be an officer or admin account", 422)
            complaint.assigned_to = officer.id
            complaint.department = officer.department or complaint.department
            if complaint.status in ("submitted", "verified"):
                complaint.status = "assigned"
            changed.append(f"assigned to {officer.name}")
            db.session.add(Notification(
                user_id=complaint.user_id, title=f"{complaint.ref} assigned",
                message=f"{officer.name} ({officer.department or 'city ops'}) is handling your report.",
                level="info", link=f"/complaints/{complaint.id}",
            ))

    if "department" in data and is_staff:
        if data["department"] in set(geo.DEPARTMENTS.values()):
            complaint.department = data["department"]
            changed.append("department updated")
    if "priority" in data and is_staff:
        complaint.priority = max(1, min(4, int(data["priority"])))
        changed.append("priority updated")
    if "severity" in data and is_staff:
        if data["severity"] in geo.SLA_HOURS:
            complaint.severity = data["severity"]
            complaint.sla_hours = geo.SLA_HOURS[data["severity"]]
            changed.append("severity updated")
    if "resolutionNote" in data:
        if not is_staff:
            return error_response("Only municipal staff can add resolutions", 403)
        complaint.resolution_note = (data["resolutionNote"] or "").strip()[:2000]
        changed.append("resolution note")
    if "title" in data and not is_staff:
        title = (data["title"] or "").strip()
        if len(title) >= 6 and complaint.status in ("submitted", "verified"):
            complaint.title = title[:180]
            changed.append("title")
    if "description" in data and not is_staff:
        desc = (data["description"] or "").strip()
        if len(desc) >= 10 and complaint.status in ("submitted", "verified"):
            complaint.description = desc
            changed.append("description")

    if not changed:
        return error_response("Nothing to update", 422)

    complaint.updated_at = utcnow()
    log_activity("complaint.updated", "complaint", complaint.id, f"{complaint.ref} · " + ", ".join(changed))
    db.session.commit()
    return jsonify(complaint.to_dict(detail=True))


@complaints_bp.get("/complaints/<int:complaint_id>/history")
def complaint_history(complaint_id):
    rows = ActivityLog.query.filter_by(entity="complaint", entity_id=complaint_id).order_by(
        ActivityLog.created_at.asc()).all()
    return jsonify({"items": [r.to_dict() for r in rows]})
