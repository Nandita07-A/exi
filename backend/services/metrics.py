"""SQL aggregations shared by the command dashboard and analytics screens."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func

from data import bengaluru as geo
from extensions import db
from models import (
    ActivityLog, BusRoute, BusStop, BusVehicle, Complaint, EmergencyRequest,
    EmergencyUnit, Notification, User, WasteReport, WasteVehicle, utcnow,
)

OPEN_STATUSES = ("submitted", "verified", "assigned", "in_progress")
RESOLVED = "resolved"


def _count_complaints(**filters) -> int:
    q = db.session.query(func.count(Complaint.id))
    for key, value in filters.items():
        column = getattr(Complaint, key)
        q = q.filter(column.in_(value)) if isinstance(value, (list, tuple)) else q.filter(column == value)
    return int(q.scalar() or 0)


def kpis() -> dict:
    total = _count_complaints()
    resolved = _count_complaints(status=RESOLVED)
    open_count = _count_complaints(status=list(OPEN_STATUSES))
    unresolved_old = db.session.query(func.count(Complaint.id)).filter(
        Complaint.status.in_(OPEN_STATUSES),
        Complaint.created_at < utcnow() - timedelta(hours=72),
    ).scalar() or 0
    critical_open = db.session.query(func.count(Complaint.id)).filter(
        Complaint.status.in_(OPEN_STATUSES), Complaint.severity.in_(("critical", "high"))
    ).scalar() or 0
    potholes_total = _count_complaints(category="pothole")
    potholes_active = db.session.query(func.count(Complaint.id)).filter(
        Complaint.category == "pothole", Complaint.status.in_(OPEN_STATUSES)
    ).scalar() or 0

    resolved_rows = db.session.query(Complaint.created_at, Complaint.resolved_at).filter(
        Complaint.resolved_at.isnot(None), Complaint.created_at.isnot(None)
    ).all()
    durations = []
    for created, resolved_at in resolved_rows:
        if not created or not resolved_at:
            continue
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if resolved_at.tzinfo is None:
            resolved_at = resolved_at.replace(tzinfo=timezone.utc)
        durations.append((resolved_at - created).total_seconds() / 3600)
    avg_resolution = round(sum(durations) / len(durations), 1) if durations else 0.0

    sla_rows = db.session.query(Complaint.sla_hours, Complaint.created_at, Complaint.resolved_at).filter(
        Complaint.resolved_at.isnot(None), Complaint.created_at.isnot(None)
    ).all()
    within = 0
    for sla, created, resolved_at in sla_rows:
        if not created or not resolved_at:
            continue
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if resolved_at.tzinfo is None:
            resolved_at = resolved_at.replace(tzinfo=timezone.utc)
        if (resolved_at - created).total_seconds() / 3600 <= (sla or 72):
            within += 1
    sla_pct = round(100 * within / len(sla_rows), 1) if sla_rows else 0.0

    citizens = db.session.query(func.count(User.id)).join(User.role).filter_by(name="citizen").scalar() or 0
    waste_pending = db.session.query(func.count(WasteReport.id)).filter(
        WasteReport.status != "collected").scalar() or 0
    emergency_active = db.session.query(func.count(EmergencyRequest.id)).filter(
        EmergencyRequest.status.in_(("open", "dispatched", "en_route", "on_scene"))).scalar() or 0
    units_available = db.session.query(func.count(EmergencyUnit.id)).filter(
        EmergencyUnit.status == "available").scalar() or 0

    return {
        "totalComplaints": total,
        "openComplaints": int(open_count),
        "resolvedComplaints": resolved,
        "resolutionRate": round(100 * resolved / total, 1) if total else 0.0,
        "potholeReports": int(potholes_total),
        "activePotholes": int(potholes_active),
        "criticalOpen": int(critical_open),
        "overdueComplaints": int(unresolved_old),
        "avgResolutionHours": avg_resolution,
        "slaCompliance": sla_pct,
        "citizens": int(citizens),
        "wastePending": int(waste_pending),
        "emergencyActive": int(emergency_active),
        "unitsAvailable": int(units_available),
        "resolvedThisWeek": int(db.session.query(func.count(Complaint.id)).filter(
            Complaint.resolved_at.isnot(None),
            Complaint.resolved_at >= utcnow() - timedelta(days=7),
        ).scalar() or 0),
        "newThisWeek": int(db.session.query(func.count(Complaint.id)).filter(
            Complaint.created_at >= utcnow() - timedelta(days=7),
        ).scalar() or 0),
    }


def trend(days: int = 30) -> list[dict]:
    now = utcnow()
    start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    rows = db.session.query(Complaint.created_at, Complaint.resolved_at).filter(
        (Complaint.created_at >= start) | (Complaint.resolved_at >= start)
    ).all()
    buckets = {}
    for i in range(days):
        day = (start + timedelta(days=i)).date()
        buckets[day] = {"date": day.isoformat(), "submitted": 0, "resolved": 0}
    for created, resolved_at in rows:
        if created:
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            key = created.date()
            if key in buckets:
                buckets[key]["submitted"] += 1
        if resolved_at:
            if resolved_at.tzinfo is None:
                resolved_at = resolved_at.replace(tzinfo=timezone.utc)
            key = resolved_at.date()
            if key in buckets:
                buckets[key]["resolved"] += 1
    series = [buckets[k] for k in sorted(buckets)]
    # 7-day moving average for the ops chart.
    for idx, point in enumerate(series):
        window = series[max(0, idx - 6): idx + 1]
        point["movingAvg"] = round(sum(p["submitted"] for p in window) / len(window), 1)
    return series


def status_mix() -> list[dict]:
    rows = db.session.query(Complaint.status, func.count(Complaint.id)).group_by(Complaint.status).all()
    order = ["submitted", "verified", "assigned", "in_progress", "resolved", "rejected"]
    counts = {status: count for status, count in rows}
    return [{"status": s, "count": int(counts.get(s, 0))} for s in order]


def category_mix() -> list[dict]:
    labels = {c["key"]: c["label"] for c in geo.COMPLAINT_TYPES}
    rows = db.session.query(
        Complaint.category, func.count(Complaint.id),
        func.sum(case((Complaint.status == RESOLVED, 1), else_=0)),
    ).group_by(Complaint.category).all()
    data = []
    for key, count, resolved in rows:
        data.append({
            "key": key, "label": labels.get(key, key.title()), "count": int(count),
            "resolved": int(resolved or 0),
            "open": int(count) - int(resolved or 0),
        })
    data.sort(key=lambda d: d["count"], reverse=True)
    return data


def severity_mix() -> list[dict]:
    rows = db.session.query(Complaint.severity, func.count(Complaint.id)).group_by(Complaint.severity).all()
    counts = dict(rows)
    return [{"severity": s, "count": int(counts.get(s, 0))} for s in ("critical", "high", "medium", "low")]


def ward_stats() -> list[dict]:
    rows = db.session.query(
        Complaint.ward,
        func.count(Complaint.id),
        func.sum(case((Complaint.status == RESOLVED, 1), else_=0)),
        func.sum(case((Complaint.category == "pothole", 1), else_=0)),
    ).group_by(Complaint.ward).all()
    agg = {r[0]: r for r in rows}
    out = []
    for ward in db.session.query(__import__("models").Ward).order_by(__import__("models").Ward.name).all():
        row = agg.get(ward.name)
        total = int(row[1]) if row else 0
        resolved = int(row[2] or 0) if row else 0
        potholes = int(row[3] or 0) if row else 0
        out.append({
            "ward": ward.name, "zone": ward.zone, "population": ward.population,
            "lat": ward.lat, "lng": ward.lng,
            "total": total, "resolved": resolved, "open": total - resolved,
            "potholes": potholes,
            "resolutionRate": round(100 * resolved / total, 1) if total else 0.0,
            "perLakh": round(total / (ward.population / 100000), 1) if ward.population else 0.0,
        })
    out.sort(key=lambda d: d["total"], reverse=True)
    return out


def transport_summary() -> dict:
    routes = db.session.query(func.count(BusRoute.id)).scalar() or 0
    stops = db.session.query(func.count(BusStop.id)).scalar() or 0
    vehicles = BusVehicle.query.limit(200).all()
    avg_freq = db.session.query(func.avg(BusRoute.frequency_min)).scalar() or 0
    return {
        "routes": int(routes), "stops": int(stops), "vehicles": len(vehicles),
        "avgFrequencyMin": round(float(avg_freq), 1),
        "inService": sum(1 for v in vehicles if v.status == "in_service"),
        "delayed": sum(1 for v in vehicles if v.status == "delayed"),
        "avgOccupancy": round(sum(v.occupancy_pct or 0 for v in vehicles) / len(vehicles), 1) if vehicles else 0,
        "feedSource": "simulated",
        "feedNote": "Vehicle positions are a synthetic demo feed, not BMTC live GPS.",
    }


def waste_summary() -> dict:
    pending = db.session.query(func.count(WasteReport.id)).filter(WasteReport.status != "collected").scalar() or 0
    collected = db.session.query(func.count(WasteReport.id)).filter(WasteReport.status == "collected").scalar() or 0
    vehicles = WasteVehicle.query.all()
    rows = db.session.query(WasteReport.ward, func.count(WasteReport.id)).group_by(WasteReport.ward).all()
    return {
        "reports": int(pending + collected), "pending": int(pending), "collected": int(collected),
        "vehicles": len(vehicles),
        "collecting": sum(1 for v in vehicles if v.status == "collecting"),
        "avgFill": round(sum(v.fill_pct or 0 for v in vehicles) / len(vehicles), 1) if vehicles else 0,
        "byWard": [{"ward": w, "reports": int(c)} for w, c in sorted(rows, key=lambda r: -r[1])],
        "tonnesThisWeek": int(pending * 0.42 + collected * 0.38 + 860),  # demo estimate, labelled in UI
        "feedSource": "simulated",
    }


def emergency_summary() -> dict:
    units = EmergencyUnit.query.all()
    active = db.session.query(func.count(EmergencyRequest.id)).filter(
        EmergencyRequest.status.in_(("open", "dispatched", "en_route", "on_scene"))).scalar() or 0
    closed = db.session.query(func.count(EmergencyRequest.id)).filter(
        EmergencyRequest.status == "closed").scalar() or 0
    return {
        "units": len(units),
        "available": sum(1 for u in units if u.status == "available"),
        "onScene": sum(1 for u in units if u.status == "on_scene"),
        "enRoute": sum(1 for u in units if u.status == "en_route"),
        "activeRequests": int(active), "closedRequests": int(closed),
        "byKind": {
            kind: sum(1 for u in units if u.kind == kind)
            for kind in ("ambulance", "fire", "police", "disaster")
        },
        "avgEtaMin": 9,
        "feedSource": "simulated",
        "contacts": geo.PUBLIC_CONTACTS,
    }


def infrastructure_status() -> list[dict]:
    open_road = db.session.query(func.count(Complaint.id)).filter(
        Complaint.category == "pothole", Complaint.status.in_(OPEN_STATUSES)).scalar() or 0
    open_waste = db.session.query(func.count(Complaint.id)).filter(
        Complaint.category == "garbage", Complaint.status.in_(OPEN_STATUSES)).scalar() or 0
    open_drain = db.session.query(func.count(Complaint.id)).filter(
        Complaint.category == "drainage", Complaint.status.in_(OPEN_STATUSES)).scalar() or 0

    def state(count, warn, crit):
        if count >= crit:
            return "critical"
        if count >= warn:
            return "degraded"
        return "operational"

    return [
        {"system": "Road network", "status": state(open_road, 25, 60), "open": int(open_road),
         "metric": f"{open_road} open road defects", "note": "Derived from open pothole complaints"},
        {"system": "Solid waste ops", "status": state(open_waste, 20, 50), "open": int(open_waste),
         "metric": f"{open_waste} open waste complaints", "note": "Derived from open garbage complaints"},
        {"system": "Storm-water drainage", "status": state(open_drain, 10, 25), "open": int(open_drain),
         "metric": f"{open_drain} open drainage complaints", "note": "Derived from open drainage complaints"},
        {"system": "Public transport", "status": "operational", "open": 0,
         "metric": f"{db.session.query(func.count(BusVehicle.id)).scalar() or 0} vehicles tracked",
         "note": "Simulated demo feed"},
        {"system": "Emergency services", "status": "operational", "open": 0,
         "metric": f"{db.session.query(func.count(EmergencyUnit.id)).filter(EmergencyUnit.status == 'available').scalar() or 0} units available",
         "note": "Simulated demo feed"},
        {"system": "Street lighting", "status": "operational", "open": 0,
         "metric": "BESCOM grid nominal", "note": "Illustrative status"},
    ]


def recent_complaints(limit: int = 8) -> list[dict]:
    rows = Complaint.query.order_by(Complaint.created_at.desc()).limit(limit).all()
    return [c.to_dict() for c in rows]


def recent_activity(limit: int = 10) -> list[dict]:
    rows = ActivityLog.query.order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return [a.to_dict() for a in rows]


def notifications_for(user_id: int | None, limit: int = 8) -> list[dict]:
    q = Notification.query.filter((Notification.user_id == user_id) | (Notification.user_id.is_(None)))
    rows = q.order_by(Notification.created_at.desc()).limit(limit).all()
    return [n.to_dict() for n in rows]


def full_dashboard(user_id: int | None = None) -> dict:
    return {
        "generatedAt": utcnow().isoformat(),
        "city": geo.CITY,
        "kpis": kpis(),
        "trend": trend(30),
        "statusMix": status_mix(),
        "categories": category_mix(),
        "severityMix": severity_mix(),
        "wards": ward_stats(),
        "transport": transport_summary(),
        "waste": waste_summary(),
        "emergency": emergency_summary(),
        "infrastructure": infrastructure_status(),
        "recentComplaints": recent_complaints(7),
        "activity": recent_activity(9),
        "notifications": notifications_for(user_id, 6),
        "dataNotice": "Complaints and municipal records are demonstration data. "
                      "Transport, emergency and waste feeds are simulated. "
                      "Landmark coordinates are approximate OSM-derived references.",
    }
