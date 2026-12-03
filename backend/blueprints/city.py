from flask import Blueprint, jsonify

from data import bengaluru as geo
from extensions import db
from models import (BusRoute, BusStop, BusVehicle, Complaint, EmergencyUnit,
                    Location, WasteVehicle, Ward)

city_bp = Blueprint("city", __name__)

OPEN = ("submitted", "verified", "assigned", "in_progress")


@city_bp.get("/city/twin")
def twin():
    complaints = Complaint.query.order_by(Complaint.created_at.desc()).limit(600).all()
    markers = [{
        "id": c.id, "ref": c.ref, "lat": c.lat, "lng": c.lng, "title": c.title,
        "category": c.category, "severity": c.severity, "status": c.status,
        "ward": c.ward, "address": c.address, "open": c.status in OPEN,
        "createdAt": c.created_at.isoformat() if c.created_at else None,
    } for c in complaints]

    routes = BusRoute.query.all()
    return jsonify({
        "city": geo.CITY,
        "bounds": geo.CITY["bounds"],
        "center": geo.CITY["center"],
        "wards": [w.to_dict() for w in Ward.query.all()],
        "landmarks": [l.to_dict() for l in Location.query.all()],
        "roads": geo.ROADS,
        "parks": geo.PARK_POLYGONS,
        "markers": markers,
        "transit": {
            "routes": [{"code": r.code, "name": r.name, "color": r.color, "path": r.path,
                        "distanceKm": r.distance_km} for r in routes],
            "stops": [s.to_dict() for s in BusStop.query.all()],
            "vehicles": [v.to_dict() for v in BusVehicle.query.all()],
            "source": "simulated",
        },
        "emergency": {
            "units": [u.to_dict() for u in EmergencyUnit.query.all()],
            "source": "simulated",
        },
        "waste": {
            "vehicles": [v.to_dict() for v in WasteVehicle.query.all()],
            "source": "simulated",
        },
        "provenance": {
            "landmarks": "Approximate WGS-84 coordinates of real Bengaluru landmarks (OSM-derived, hand-curated).",
            "roads": "Generalised centrelines of real road corridors — not survey-grade alignments.",
            "buildings": "PROCEDURAL / ILLUSTRATIVE masses generated client-side. These are not real building footprints.",
            "complaints": "Live municipal database records (demonstration data).",
            "transit": "Indicative BMTC corridor extract; vehicle positions simulated.",
            "notice": "This is an illustrative digital twin anchored to real geography — not an authoritative city model.",
        },
    })
