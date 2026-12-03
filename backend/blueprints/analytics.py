import csv
import io
from datetime import timedelta

from flask import Blueprint, Response, jsonify, request
from sqlalchemy import func

from data import bengaluru as geo
from extensions import db
from models import ActivityLog, Complaint, User, utcnow
from security import roles_required
from services.metrics import (category_mix, kpis, severity_mix, status_mix,
                              trend, ward_stats)

analytics_bp = Blueprint("analytics", __name__)

OPEN = ("submitted", "verified", "assigned", "in_progress")


@analytics_bp.get("/analytics/overview")
def overview():
    days = min(max(int(request.args.get("days", 30)), 7), 180)
    start = utcnow() - timedelta(days=days)

    # Average resolution time per category.
    rows = db.session.query(
        Complaint.category, Complaint.created_at, Complaint.resolved_at
    ).filter(Complaint.resolved_at.isnot(None), Complaint.resolved_at >= start).all()
    buckets = {}
    for category, created, resolved_at in rows:
        if not created or not resolved_at:
            continue
        if created.tzinfo is None:
            created = created.replace(tzinfo=created.tzinfo or __import__("datetime").timezone.utc)
        delta = (resolved_at.replace(tzinfo=None) - created.replace(tzinfo=None)).total_seconds() / 3600
        buckets.setdefault(category, []).append(delta)
    labels = {c["key"]: c["label"] for c in geo.COMPLAINT_TYPES}
    resolution_by_category = [
        {"key": k, "label": labels.get(k, k.title()),
         "avgHours": round(sum(v) / len(v), 1), "resolved": len(v)}
        for k, v in buckets.items()
    ]
    resolution_by_category.sort(key=lambda d: d["avgHours"], reverse=True)

    # Officer workload + closure rate.
    officers = User.query.join(User.role).filter_by(name="officer").all()
    officer_rows = []
    for officer in officers:
        total = Complaint.query.filter_by(assigned_to=officer.id).count()
        closed = Complaint.query.filter_by(assigned_to=officer.id, status="resolved").count()
        open_count = Complaint.query.filter(
            Complaint.assigned_to == officer.id, Complaint.status.in_(OPEN)).count()
        officer_rows.append({
            "id": officer.id, "name": officer.name, "department": officer.department,
            "assigned": total, "resolved": closed, "open": open_count,
            "closureRate": round(100 * closed / total, 1) if total else 0,
        })
    officer_rows.sort(key=lambda d: d["assigned"], reverse=True)

    # Hotspot points (complaint density by ~600 m grid) for the map.
    points = db.session.query(Complaint.lat, Complaint.lng, Complaint.severity,
                              Complaint.status, Complaint.category).all()
    grid = {}
    for lat, lng, severity, status, category in points:
        key = (round(lat, 2), round(lng, 2))
        cell = grid.setdefault(key, {"lat": 0.0, "lng": 0.0, "count": 0, "open": 0,
                                     "critical": 0, "potholes": 0})
        cell["lat"] += lat; cell["lng"] += lng; cell["count"] += 1
        if status in OPEN:
            cell["open"] += 1
        if severity in ("critical", "high"):
            cell["critical"] += 1
        if category == "pothole":
            cell["potholes"] += 1
    hotspots = []
    for cell in grid.values():
        n = cell["count"]
        hotspots.append({
            "lat": round(cell["lat"] / n, 5), "lng": round(cell["lng"] / n, 5),
            "count": n, "open": cell["open"], "highSeverity": cell["critical"],
            "potholes": cell["potholes"],
            "intensity": round(min(1.0, n / 14), 2),
        })
    hotspots.sort(key=lambda h: h["count"], reverse=True)

    weeks = []
    for i in range(0, days, 7):
        w_start = start + timedelta(days=i)
        w_end = w_start + timedelta(days=7)
        submitted = Complaint.query.filter(Complaint.created_at >= w_start,
                                           Complaint.created_at < w_end).count()
        resolved = Complaint.query.filter(Complaint.resolved_at >= w_start,
                                          Complaint.resolved_at < w_end).count()
        weeks.append({"label": f"W{i // 7 + 1}", "submitted": submitted, "resolved": resolved})

    return jsonify({
        "rangeDays": days,
        "generatedAt": utcnow().isoformat(),
        "kpis": kpis(),
        "trend": trend(days),
        "categories": category_mix(),
        "wards": ward_stats(),
        "statusMix": status_mix(),
        "severityMix": severity_mix(),
        "resolutionByCategory": resolution_by_category,
        "officers": officer_rows,
        "hotspots": hotspots[:40],
        "weekly": weeks,
        "departments": [
            {"department": dept, "assigned": Complaint.query.filter_by(department=dept).count(),
             "resolved": Complaint.query.filter_by(department=dept, status="resolved").count()}
            for dept in sorted(set(geo.DEPARTMENTS.values()))
        ],
        "dataNotice": "All figures are computed live from the municipal database. "
                      "Seed records are demonstration data.",
    })


@analytics_bp.get("/analytics/export.csv")
@roles_required("admin", "officer")
def export_csv():
    rows = Complaint.query.order_by(Complaint.created_at.desc()).all()
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["ref", "created_at", "category", "title", "ward", "severity", "status",
                     "department", "assignee", "lat", "lng", "resolved_at", "resolution_hours"])
    for c in rows:
        hours = ""
        if c.created_at and c.resolved_at:
            hours = round((c.resolved_at.replace(tzinfo=None) - c.created_at.replace(tzinfo=None)).total_seconds() / 3600, 1)
        writer.writerow([c.ref, c.created_at.isoformat() if c.created_at else "", c.category, c.title,
                         c.ward, c.severity, c.status, c.department or "",
                         c.assignee.name if c.assignee else "", c.lat, c.lng,
                         c.resolved_at.isoformat() if c.resolved_at else "", hours])
    return Response(
        buffer.getvalue(), mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=uribinix-complaints.csv"},
    )
