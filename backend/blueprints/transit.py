import math
import time

from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from data import bengaluru as geo
from extensions import db
from models import BusRoute, BusStop, BusVehicle
from services.metrics import transport_summary

transit_bp = Blueprint("transit", __name__)


def _point_on_path(path, t):
    t = t % 1.0
    if len(path) < 2:
        return path[0] if path else (None, None)
    seg = t * (len(path) - 1)
    i = min(int(seg), len(path) - 2)
    f = seg - i
    (a_lat, a_lng), (b_lat, b_lng) = path[i], path[i + 1]
    return round(a_lat + (b_lat - a_lat) * f, 6), round(a_lng + (b_lng - a_lng) * f, 6)


@transit_bp.get("/transit/routes")
def routes():
    q = (request.args.get("q") or "").strip()
    query = BusRoute.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(BusRoute.code.ilike(like), BusRoute.name.ilike(like),
                                 BusRoute.origin.ilike(like), BusRoute.destination.ilike(like)))
    rows = query.order_by(BusRoute.code).all()
    include_path = request.args.get("paths", "1") != "0"
    return jsonify({
        "items": [r.to_dict(with_path=include_path) for r in rows],
        "source": "Indicative BMTC corridor extract (demo). Verify against official BMTC data.",
    })


@transit_bp.get("/transit/routes/<int:route_id>")
def route_detail(route_id):
    route = db.session.get(BusRoute, route_id)
    if not route:
        return jsonify({"error": "Route not found", "status": 404}), 404
    vehicles = BusVehicle.query.filter_by(route_id=route.id).all()
    data = route.to_dict()
    data["vehicles"] = [v.to_dict() for v in vehicles]
    data["stopCount"] = len(route.stops)
    data["analytics"] = {
        "distanceKm": route.distance_km,
        "frequencyMin": route.frequency_min,
        "stopsPerKm": round(len(route.stops) / route.distance_km, 2) if route.distance_km else 0,
        "farePerKm": round(((route.fare_min + route.fare_max) / 2) / route.distance_km, 2) if route.distance_km else 0,
    }
    return jsonify(data)


@transit_bp.get("/transit/stops")
def stops():
    q = (request.args.get("q") or "").strip()
    query = BusStop.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(BusStop.name.ilike(like), BusStop.code.ilike(like), BusStop.ward.ilike(like)))
    rows = query.order_by(BusStop.name).all()
    return jsonify({"items": [s.to_dict() for s in rows], "total": len(rows)})


@transit_bp.get("/transit/vehicles")
def vehicles():
    """Synthetic demo feed: positions advance along each route on a simulated clock."""
    phase = (time.time() % 3600) / 3600.0
    rows = BusVehicle.query.all()
    for vehicle in rows:
        route = vehicle.route
        if not route or not route.path:
            continue
        path = route.path
        # Keep the seeded position as the anchor, then advance slowly.
        base = (vehicle.id * 0.137) % 1.0
        lat, lng = _point_on_path(path, base + phase * 0.9)
        vehicle.lat, vehicle.lng = lat, lng
    db.session.commit()
    return jsonify({
        "items": [v.to_dict() for v in rows],
        "source": "simulated",
        "notice": "Synthetic demo feed. These are not BMTC live GPS positions.",
        "simulatedMotion": True,
    })


@transit_bp.get("/transit/arrivals")
def arrivals():
    """Schedule-based ETA estimates (not live tracking)."""
    stop_id = request.args.get("stopId", type=int)
    if stop_id:
        stop = db.session.get(BusStop, stop_id)
        if not stop:
            return jsonify({"error": "Stop not found", "status": 404}), 404
    else:
        stop = BusStop.query.filter_by(code="BMTC-MAJ").first()
    now_minutes = (time.time() // 60) % 1440
    out = []
    for route in stop.routes:
        freq = route.frequency_min or 15
        offset = (hash(route.code) % freq)
        eta1 = int((freq - (now_minutes + offset) % freq) or freq)
        eta2 = eta1 + freq
        eta3 = eta2 + freq
        out.append({
            "routeCode": route.code, "routeName": route.name, "color": route.color,
            "headwayMin": freq, "etas": [eta1, eta2, eta3],
            "fareRange": f"₹{route.fare_min}–{route.fare_max}",
            "source": "simulated schedule estimate",
        })
    out.sort(key=lambda r: r["etas"][0])
    return jsonify({
        "stop": stop.to_dict(), "arrivals": out,
        "notice": "ETAs are derived from published headway in the demo extract — not live vehicle tracking.",
    })


@transit_bp.get("/transit/analytics")
def analytics():
    summary = transport_summary()
    rows = BusRoute.query.all()
    freq_buckets = {"<=10 min": 0, "11–15 min": 0, "16–25 min": 0, ">25 min": 0}
    for r in rows:
        f = r.frequency_min or 0
        if f <= 10:
            freq_buckets["<=10 min"] += 1
        elif f <= 15:
            freq_buckets["11–15 min"] += 1
        elif f <= 25:
            freq_buckets["16–25 min"] += 1
        else:
            freq_buckets[">25 min"] += 1
    vehicles = BusVehicle.query.all()
    load = []
    for r in rows:
        v = [x for x in vehicles if x.route_id == r.id]
        load.append({
            "route": r.code,
            "occupancy": round(sum(x.occupancy_pct or 0 for x in v) / len(v), 1) if v else 0,
            "vehicles": len(v),
        })
    stops = BusStop.query.all()
    by_ward = {}
    for s in stops:
        by_ward[s.ward or "Unknown"] = by_ward.get(s.ward or "Unknown", 0) + 1
    return jsonify({
        "summary": summary,
        "frequency": [{"bucket": k, "routes": v} for k, v in freq_buckets.items()],
        "routeLoad": load,
        "stopsByWard": [{"ward": k, "stops": v} for k, v in sorted(by_ward.items(), key=lambda x: -x[1])],
        "fareBand": {
            "min": min((r.fare_min for r in rows), default=0),
            "max": max((r.fare_max for r in rows), default=0),
            "avgDistanceKm": round(sum(r.distance_km or 0 for r in rows) / len(rows), 1) if rows else 0,
        },
        "punctuality": {"onTimePct": 87, "source": "simulated"},
        "dataNotice": "Route metadata is an indicative BMTC demo extract; occupancy and punctuality are simulated.",
    })


@transit_bp.get("/transit/network")
def network():
    routes_out = []
    for r in BusRoute.query.all():
        routes_out.append({"code": r.code, "name": r.name, "color": r.color, "path": r.path,
                           "distanceKm": r.distance_km, "frequencyMin": r.frequency_min})
    return jsonify({"routes": routes_out, "stops": [s.to_dict() for s in BusStop.query.all()],
                    "bounds": geo.CITY["bounds"], "city": geo.CITY})
