import math
import random
from datetime import datetime

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

from data import bengaluru as geo
from extensions import db
from models import ActivityLog, EmergencyRequest, EmergencyUnit, Notification, utcnow
from security import (auth_required, current_user, error_response, log_activity,
                      optional_auth, roles_required)
from services.metrics import emergency_summary

emergency_bp = Blueprint("emergency", __name__)

VALID_STATUS = ("open", "dispatched", "en_route", "on_scene", "closed")
ALLOWED = {
    "open": {"dispatched", "closed"},
    "dispatched": {"en_route", "on_scene", "closed"},
    "en_route": {"on_scene", "closed"},
    "on_scene": {"closed", "en_route"},
    "closed": set(),
}
TYPE_TO_KIND = {"medical": "ambulance", "fire": "fire", "police": "police",
                "accident": "ambulance", "disaster": "disaster"}


def _distance_km(a_lat, a_lng, b_lat, b_lng):
    r = 6371.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp = math.radians(b_lat - a_lat)
    dl = math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def _ref() -> str:
    return f"EMR-{datetime.now().strftime('%y')}-{random.randint(1000, 9999)}"


@emergency_bp.get("/emergency/summary")
def summary():
    data = emergency_summary()
    data["unitPositions"] = [u.to_dict() for u in EmergencyUnit.query.all()]
    return jsonify(data)


@emergency_bp.get("/emergency/units")
def units():
    kind = request.args.get("kind")
    query = EmergencyUnit.query
    if kind and kind != "all":
        query = query.filter(EmergencyUnit.kind == kind)
    return jsonify({"items": [u.to_dict() for u in query.all()],
                    "source": "simulated", "notice": "Unit locations are synthetic demo positions."})


@emergency_bp.get("/emergency/contacts")
def contacts():
    return jsonify({"items": geo.PUBLIC_CONTACTS})


@emergency_bp.get("/emergency/requests")
@optional_auth
def requests_list():
    user = g.get("current_user")
    query = EmergencyRequest.query
    status = request.args.get("status")
    if status and status != "all":
        query = query.filter(EmergencyRequest.status == status)
    if request.args.get("mine") in ("1", "true") and user:
        query = query.filter(EmergencyRequest.user_id == user.id)
    rows = query.order_by(EmergencyRequest.created_at.desc()).limit(min(int(request.args.get("limit", 40)), 100)).all()
    return jsonify({"items": [r.to_dict() for r in rows], "total": query.count()})


@emergency_bp.post("/emergency/requests")
@auth_required
def create_request():
    user = current_user()
    data = request.get_json(silent=True) or {}
    kind = data.get("type")
    if kind not in TYPE_TO_KIND:
        return error_response("Choose a valid emergency type", 422, {"type": "Invalid type."})
    try:
        lat = float(data.get("lat")); lng = float(data.get("lng"))
    except (TypeError, ValueError):
        return error_response("Location is required for dispatch", 422, {"location": "Set a location."})
    address = (data.get("address") or "").strip()[:255]
    description = (data.get("description") or "").strip()[:1000]

    candidates = EmergencyUnit.query.filter_by(kind=TYPE_TO_KIND[kind], status="available").all()
    if not candidates:
        candidates = EmergencyUnit.query.filter_by(kind=TYPE_TO_KIND[kind]).all()
    unit = min(candidates, key=lambda u: _distance_km(lat, lng, u.lat, u.lng)) if candidates else None
    distance = _distance_km(lat, lng, unit.lat, unit.lng) if unit else 4.0
    eta = max(3, int(distance / 0.55))  # ~33 km/h average response speed

    req = EmergencyRequest(
        ref=_ref(), user_id=user.id, type=kind, lat=lat, lng=lng, address=address,
        description=description, priority=data.get("priority", "high"),
        status="dispatched" if unit else "open",
        unit_callsign=unit.callsign if unit else None,
        eta_min=eta if unit else None,
        dispatched_at=utcnow() if unit else None, is_demo=False,
    )
    db.session.add(req)
    if unit:
        unit.status = "en_route" if distance > 0.4 else "on_scene"
    db.session.add(Notification(
        user_id=user.id, title=f"{req.ref} dispatched",
        message=(f"{unit.callsign} ({unit.base}) en route, ETA ~{eta} min." if unit else
                 "Request logged; control room is assigning the nearest unit."),
        level="critical", link="/emergency",
    ))
    log_activity("emergency.dispatched" if unit else "emergency.created", "emergency", None,
                 f"{req.ref} · {kind} · {unit.callsign if unit else 'unassigned'}")
    db.session.commit()
    payload = req.to_dict()
    payload["unitDetail"] = unit.to_dict() if unit else None
    payload["distanceKm"] = round(distance, 1)
    return jsonify(payload), 201


@emergency_bp.patch("/emergency/requests/<int:request_id>")
@roles_required("admin", "officer")
def update_request(request_id):
    req = db.session.get(EmergencyRequest, request_id)
    if not req:
        return error_response("Emergency request not found", 404)
    data = request.get_json(silent=True) or {}
    if "status" in data:
        new = data["status"]
        if new not in VALID_STATUS:
            return error_response("Unknown status", 422)
        if new not in ALLOWED.get(req.status, set()):
            return error_response(f"Illegal transition {req.status} → {new}", 409)
        req.status = new
        if new == "closed":
            req.resolved_at = utcnow()
            if req.unit_callsign:
                unit = EmergencyUnit.query.filter_by(callsign=req.unit_callsign).first()
                if unit:
                    unit.status = "available"
        if new in ("dispatched", "en_route") and not req.dispatched_at:
            req.dispatched_at = utcnow()
    if "unit" in data:
        unit = EmergencyUnit.query.filter_by(callsign=data["unit"]).first()
        if not unit:
            return error_response("Unknown unit callsign", 422)
        req.unit_callsign = unit.callsign
        req.eta_min = data.get("etaMin", req.eta_min or 8)
    if "etaMin" in data:
        req.eta_min = max(1, int(data["etaMin"]))
    log_activity("emergency.updated", "emergency", None, f"{req.ref} → {req.status}")
    db.session.add(Notification(
        user_id=req.user_id, title=f"{req.ref} · {req.status.replace('_', ' ').title()}",
        message=f"Emergency response status updated to {req.status.replace('_', ' ')}.",
        level="success" if req.status == "closed" else "info", link="/emergency",
    ))
    db.session.commit()
    return jsonify(req.to_dict())
