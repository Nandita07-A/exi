import random
from datetime import datetime

from flask import Blueprint, g, jsonify, request

from data import bengaluru as geo
from extensions import db
from models import Complaint, Notification, WasteReport, WasteSchedule, WasteVehicle, utcnow
from security import auth_required, current_user, error_response, log_activity, optional_auth
from services.metrics import waste_summary

waste_bp = Blueprint("waste", __name__)

GUIDANCE = [
    {"stream": "Wet / Green", "color": "#22C55E", "items": ["Vegetable peels", "Cooked food", "Garden trimmings", "Tea leaves"],
     "note": "Collected daily in the green bin. Keep free of plastic bags."},
    {"stream": "Dry / Blue", "color": "#00D4FF", "items": ["Paper & cardboard", "Plastic containers", "Glass", "Metal"],
     "note": "Rinse containers. Flatten cartons to save vehicle space."},
    {"stream": "Reject / Red", "color": "#EF4444", "items": ["Sanitary waste", "Diapers", "Bandages", "Broken ceramics"],
     "note": "Wrap securely and hand to the collector separately."},
    {"stream": "Hazardous", "color": "#F5A623", "items": ["Batteries", "Paint", "E-waste", "Expired medicines"],
     "note": "Drop at a BBMP dry-waste collection centre — never mix with household bins."},
]

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


@waste_bp.get("/waste/summary")
def summary():
    data = waste_summary()
    data["guidance"] = GUIDANCE
    data["schedulesToday"] = WasteSchedule.query.filter_by(
        day_of_week=datetime.now().weekday()).count()
    return jsonify(data)


@waste_bp.get("/waste/schedules")
def schedules():
    ward = request.args.get("ward")
    day = request.args.get("day", type=int)
    query = WasteSchedule.query
    if ward:
        query = query.filter(WasteSchedule.ward == ward)
    if day is not None:
        query = query.filter(WasteSchedule.day_of_week == day)
    rows = query.order_by(WasteSchedule.ward, WasteSchedule.day_of_week).all()
    items = []
    for r in rows:
        item = r.to_dict()
        item["day"] = DAYS[r.day_of_week]
        item["isToday"] = r.day_of_week == datetime.now().weekday()
        items.append(item)
    return jsonify({"items": items, "days": DAYS, "today": datetime.now().weekday()})


@waste_bp.get("/waste/vehicles")
def vehicles():
    return jsonify({"items": [v.to_dict() for v in WasteVehicle.query.all()],
                    "source": "simulated",
                    "notice": "Vehicle positions are synthetic demo data, not live GPS."})


@waste_bp.get("/waste/reports")
@optional_auth
def reports():
    user = g.get("current_user")
    query = WasteReport.query
    if request.args.get("mine") in ("1", "true") and user:
        query = query.filter(WasteReport.user_id == user.id)
    if request.args.get("status"):
        query = query.filter(WasteReport.status == request.args["status"])
    rows = query.order_by(WasteReport.created_at.desc()).limit(60).all()
    return jsonify({"items": [r.to_dict() for r in rows], "total": query.count()})


@waste_bp.get("/waste/by-ward")
def by_ward():
    rows = db.session.query(WasteReport.ward, db.func.count(WasteReport.id)).group_by(WasteReport.ward).all()
    counts = {w: c for w, c in rows}
    out = []
    for ward in geo.WARDS:
        total = counts.get(ward["name"], 0)
        out.append({
            "ward": ward["name"], "population": ward["population"], "reports": total,
            "perLakh": round(total / (ward["population"] / 100000), 1) if ward["population"] else 0,
            "vehicle": next((v["vehicle_no"] for v in geo.WASTE_VEHICLES if v["ward"] == ward["name"]), None),
        })
    out.sort(key=lambda d: d["reports"], reverse=True)
    return jsonify({"items": out})


@waste_bp.post("/waste/reports")
@auth_required
def create_report():
    user = current_user()
    data = request.get_json(silent=True) or {}
    try:
        lat = float(data.get("lat")); lng = float(data.get("lng"))
    except (TypeError, ValueError):
        return error_response("Location is required", 422, {"location": "Set the location."})
    waste_type = data.get("wasteType") if data.get("wasteType") in ("mixed", "wet", "dry", "hazardous", "construction") else "mixed"
    severity = data.get("severity") if data.get("severity") in geo.SLA_HOURS else "medium"
    ward = data.get("ward") if data.get("ward") in {w["name"] for w in geo.WARDS} else None
    if not ward:
        ward = min(geo.WARDS, key=lambda w: (w["lat"] - lat) ** 2 + (w["lng"] - lng) ** 2)["name"]

    from blueprints.complaints import new_ref, haversine_km  # noqa: F401
    complaint = Complaint(
        ref=new_ref(), user_id=user.id, category="garbage",
        title=(data.get("title") or f"{waste_type.title()} waste accumulation reported")[:180],
        description=(data.get("description") or "Citizen waste report filed from the Waste Intelligence module.")[:4000],
        lat=lat, lng=lng, address=(data.get("address") or "")[:255], ward=ward,
        severity=severity, status="submitted", department=geo.DEPARTMENTS["garbage"],
        priority={"critical": 1, "high": 2, "medium": 3, "low": 4}[severity],
        sla_hours=geo.SLA_HOURS[severity],
    )
    db.session.add(complaint)
    db.session.flush()
    report = WasteReport(
        ref=f"WST-{datetime.now().strftime('%y')}-{complaint.id}", user_id=user.id,
        complaint_id=complaint.id, waste_type=waste_type, severity=severity,
        lat=lat, lng=lng, ward=ward, address=complaint.address,
    )
    db.session.add(report)
    db.session.add(Notification(
        user_id=user.id, title=f"{complaint.ref} waste report logged",
        message=f"Solid Waste Management will collect from {ward} within {geo.SLA_HOURS[severity]} hours.",
        level="info", link=f"/complaints/{complaint.id}",
    ))
    log_activity("waste.reported", "complaint", complaint.id, f"{complaint.ref} · {waste_type} · {ward}")
    db.session.commit()
    return jsonify({"report": report.to_dict(), "complaint": complaint.to_dict()}), 201


@waste_bp.patch("/waste/reports/<int:report_id>")
@auth_required
def update_report(report_id):
    user = current_user()
    if user.role_name not in ("admin", "officer"):
        return error_response("Only municipal staff can update collection status", 403)
    report = db.session.get(WasteReport, report_id)
    if not report:
        return error_response("Waste report not found", 404)
    data = request.get_json(silent=True) or {}
    if data.get("status") in ("reported", "scheduled", "collected"):
        report.status = data["status"]
        if report.complaint_id and data["status"] == "collected":
            complaint = db.session.get(Complaint, report.complaint_id)
            if complaint and complaint.status not in ("resolved", "rejected"):
                complaint.status = "in_progress"
    db.session.commit()
    return jsonify(report.to_dict())
