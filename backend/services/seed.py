"""Deterministic demo dataset for URBINIX.

Everything inserted here is explicitly municipal demo data:
  * complaints, emergency requests, waste activity and vehicle positions are
    SIMULATED records for demonstration (flagged `is_demo` / source=simulated);
  * landmarks and wards come from `data/bengaluru.py` (approximate real geography);
  * pothole detections are NEVER seeded — they only exist after a real upload
    and real inference run through RoadTrace.

The generator is seeded, so every fresh install produces the same dataset.
"""
from __future__ import annotations

import math
import random
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from data import bengaluru as geo
from extensions import db
from models import (
    ActivityLog, BusRoute, BusStop, BusVehicle, Complaint, EmergencyRequest,
    EmergencyUnit, Location, Notification, Role, User, Ward, WasteReport,
    WasteSchedule, WasteVehicle, utcnow,
)

RNG = random.Random(20260214)

TEMPLATES = {
    "pothole": [
        ("Deep pothole on carriageway", "Pothole approx {size} cm wide near the bus stop; two-wheelers swerving into traffic."),
        ("Road surface broken after rain", "Asphalt has crumbled over a {size} m stretch. Standing water hides the depth."),
        ("Multiple potholes at junction", "Cluster of {n} potholes at the signal junction, hazardous for night traffic."),
        ("Sunken road patch near school", "Road has sunk near the school gate; school vans are avoiding the lane."),
    ],
    "garbage": [
        ("Garbage not collected for 3 days", "Black spot forming near the corner shop. Segregated bins overflowing."),
        ("Overflowing bin at main road", "Public bin has not been emptied; waste spilling onto the footpath."),
        ("Construction debris dumped on footpath", "Debris blocking pedestrian access for {size} metres."),
        ("Illegal dumping near vacant plot", "Mixed waste dumped overnight, attracting strays and mosquitoes."),
    ],
    "streetlight": [
        ("Streetlight not working", "{n} streetlights dark on this stretch since last week."),
        ("Flickering streetlight", "Light flickers continuously, causes glare for commuters."),
        ("Dark stretch near bus stop", "No working light between the bus stop and the pedestrian crossing."),
    ],
    "drainage": [
        ("Storm water drain blocked", "Silt and plastic choking the drain; water logging after every shower."),
        ("Sewage overflow on road", "Manhole overflowing for two days, strong odour, health hazard."),
        ("Waterlogging at underpass", "Knee-deep water after rain; {size} vehicles stalled this week."),
    ],
    "water": [
        ("No water supply in the area", "Supply has been irregular for {n} days; tankers required."),
        ("Contaminated water from tap", "Discoloured water with sediment since yesterday morning."),
        ("Pipeline leakage on main road", "Continuous leak wasting water and weakening the road edge."),
    ],
    "traffic": [
        ("Traffic signal not functioning", "Signal dark during peak hours, manual diversion needed."),
        ("Zebra crossing faded", "Crossing markings erased; pedestrians crossing at risk."),
        ("Illegal parking blocking lane", "Parked vehicles narrowing the lane to a single file."),
    ],
    "other": [
        ("Footpath broken and unsafe", "Paving slabs broken over {size} metres, trip hazard for seniors."),
        ("Public toilet needs maintenance", "Facility out of order and unclean for over a week."),
        ("Stray dog menace near park", "Pack of strays near the children's play area in the evening."),
    ],
}

SEVERITIES = ["low", "medium", "high", "critical"]
SEVERITY_WEIGHTS = {"pothole": [0.06, 0.30, 0.44, 0.20], "garbage": [0.16, 0.46, 0.30, 0.08],
                    "streetlight": [0.42, 0.44, 0.12, 0.02], "drainage": [0.08, 0.30, 0.42, 0.20],
                    "water": [0.20, 0.44, 0.28, 0.08], "traffic": [0.18, 0.40, 0.32, 0.10],
                    "other": [0.40, 0.42, 0.16, 0.02]}
CATEGORY_WEIGHTS = [("pothole", 0.31), ("garbage", 0.24), ("streetlight", 0.12), ("drainage", 0.11),
                    ("water", 0.09), ("traffic", 0.08), ("other", 0.05)]

ROLES = [
    ("admin", "Municipal administrator with full command-centre access"),
    ("officer", "Department field officer who resolves assigned complaints"),
    ("citizen", "Resident who reports civic issues and tracks them"),
]

OFFICERS = [
    ("Arjun Mehta", "officer@uribinix.in", "BBMP Road Infrastructure", "Koramangala", "#F5A623"),
    ("Kavya Iyer", "kavya.iyer@uribinix.in", "BBMP Solid Waste Management", "Indiranagar", "#22C55E"),
    ("Rahul Nair", "rahul.nair@uribinix.in", "BESCOM Street Lighting", "Jayanagar", "#38BDF8"),
    ("Meera Krishnan", "meera.krishnan@uribinix.in", "BBMP Storm Water Drain", "Malleshwaram", "#A78BFA"),
]

CITIZENS = [
    ("Priya Sharma", "citizen@uribinix.in", "Koramangala", "#F472B6"),
    ("Vikram Shetty", "vikram.shetty@example.in", "Indiranagar", "#00D4FF"),
    ("Ananya Rao", "ananya.rao@example.in", "Jayanagar", "#34D399"),
    ("Imran Khan", "imran.khan@example.in", "Shivajinagar", "#FBBF24"),
    ("Deepa Gowda", "deepa.gowda@example.in", "Basavanagudi", "#FB7185"),
    ("Sanjay Patil", "sanjay.patil@example.in", "Malleshwaram", "#60A5FA"),
]


def _weighted_choice(pairs):
    total = sum(w for _, w in pairs)
    r = RNG.uniform(0, total)
    upto = 0.0
    for value, weight in pairs:
        upto += weight
        if r <= upto:
            return value
    return pairs[-1][0]


def _severity_for(category: str) -> str:
    weights = SEVERITY_WEIGHTS.get(category, SEVERITY_WEIGHTS["other"])
    return RNG.choices(SEVERITIES, weights=weights, k=1)[0]


def _ward_offset(ward: Ward, spread: float = 0.013):
    dlat = RNG.uniform(-spread, spread)
    dlng = RNG.uniform(-spread, spread)
    return round(ward.lat + dlat, 6), round(ward.lng + dlng, 6)


def _ref(prefix: str, seq: int) -> str:
    return f"{prefix}-26-{seq:04d}"


def _point_on_path(path, t: float):
    if not path:
        return None
    if len(path) == 1:
        return path[0]
    seg = t * (len(path) - 1)
    i = min(int(seg), len(path) - 2)
    frac = seg - i
    (lat1, lng1), (lat2, lng2) = path[i], path[i + 1]
    return round(lat1 + (lat2 - lat1) * frac, 6), round(lng1 + (lng2 - lng1) * frac, 6)


def seed_if_empty() -> dict:
    if db.session.execute(select(User.id).limit(1)).first():
        return {"seeded": False, "reason": "database already populated"}

    now = utcnow()
    roles = {}
    for name, desc in ROLES:
        role = Role(name=name, description=desc)
        db.session.add(role)
        roles[name] = role
    db.session.flush()

    users = []
    admin = User(name="Nandita Rao", email="admin@uribinix.in", phone="+91 80 2266 0000",
                 role_id=roles["admin"].id, department="BBMP Command Centre", ward="Shivajinagar",
                 avatar_color="#00D4FF", is_active=True)
    admin.set_password("Admin@123")
    db.session.add(admin); users.append(admin)

    for name, email, dept, ward, color in OFFICERS:
        u = User(name=name, email=email, phone="+91 80 2266 10" + str(len(users)).zfill(2),
                 role_id=roles["officer"].id, department=dept, ward=ward, avatar_color=color)
        u.set_password("Officer@123")
        db.session.add(u); users.append(u)

    for name, email, ward, color in CITIZENS:
        u = User(name=name, email=email, phone="+91 98" + str(RNG.randint(10, 99)) + " " + str(RNG.randint(10000, 99999)),
                 role_id=roles["citizen"].id, ward=ward, avatar_color=color)
        u.set_password("Citizen@123")
        db.session.add(u); users.append(u)
    db.session.flush()

    officer_ids = [u.id for u in users if u.role_id == roles["officer"].id]
    citizen_users = [u for u in users if u.role_id == roles["citizen"].id]

    wards = []
    for w in geo.WARDS:
        ward = Ward(**w)
        db.session.add(ward); wards.append(ward)
    db.session.flush()
    ward_by_name = {w.name: w for w in wards}

    for lm in geo.LANDMARKS:
        db.session.add(Location(
            name=lm["name"], kind=lm["kind"], lat=lm["lat"], lng=lm["lng"], ward=lm.get("ward"),
            description=lm.get("description"), height_m=lm.get("height_m"), footprint_m=lm.get("footprint_m"),
        ))

    # ── Bus network ────────────────────────────────────────────────────────
    def _stop_key(name):
        # "Kempegowda Bus Station (Majestic)" and "Kempegowda Bus Station" are the same stop
        cleaned = re.sub(r"\(.*?\)", "", name)
        return re.sub(r"[^a-z0-9 ]", "", cleaned.lower()).strip()

    stops_by_name = {}
    for s in geo.BUS_STOPS:
        stop = BusStop(**s)
        db.session.add(stop); stops_by_name[_stop_key(s["name"])] = stop
    db.session.flush()

    routes = []
    for r in geo.BUS_ROUTES:
        route = BusRoute(
            code=r["code"], name=r["name"], operator=r["operator"], origin=r["origin"],
            destination=r["destination"], fare_min=r["fare_min"], fare_max=r["fare_max"],
            distance_km=r["distance_km"], frequency_min=r["frequency_min"],
            service_hours=r["service_hours"], color=r["color"],
            path_json=__import__("json").dumps(r["path"]),
        )
        for stop_name in r["stops"]:
            stop = stops_by_name.get(_stop_key(stop_name))
            if stop:
                route.stops.append(stop)
        db.session.add(route); routes.append(route)
    db.session.flush()

    for idx, route in enumerate(routes):
        for slot in range(2):
            t = 0.18 + slot * 0.42 + (idx % 3) * 0.06
            point = _point_on_path(route.path, min(0.95, t))
            if not point:
                continue
            db.session.add(BusVehicle(
                vehicle_no=f"KA-01-F{2000 + idx * 2 + slot}", route_id=route.id,
                lat=point[0], lng=point[1],
                occupancy_pct=RNG.randint(28, 92),
                status=RNG.choice(["in_service", "in_service", "in_service", "delayed"]),
                source="simulated",
            ))

    # ── Emergency fleet ────────────────────────────────────────────────────
    for unit in geo.EMERGENCY_UNITS:
        db.session.add(EmergencyUnit(**unit))
    db.session.flush()

    # ── Complaints ─────────────────────────────────────────────────────────
    status_plan = [
        ("resolved", 0.57), ("in_progress", 0.11), ("assigned", 0.10),
        ("verified", 0.07), ("submitted", 0.13), ("rejected", 0.02),
    ]
    created_complaints = []
    total = 168
    for i in range(total):
        category = _weighted_choice(CATEGORY_WEIGHTS)
        wards_pool = list(ward_by_name.values())
        weights = [1.0 / (1 + abs(w.lat - geo.CITY["center"]["lat"]) * 40 + abs(w.lng - geo.CITY["center"]["lng"]) * 40) for w in wards_pool]
        ward = RNG.choices(wards_pool, weights=weights, k=1)[0]
        lat, lng = _ward_offset(ward)
        title_tpl, desc_tpl = RNG.choice(TEMPLATES[category])
        title = title_tpl.format(size=RNG.randint(30, 140), n=RNG.randint(2, 6))
        description = desc_tpl.format(size=RNG.choice([1.5, 2, 3, 4, 6, 8]), n=RNG.randint(2, 6))
        severity = _severity_for(category)
        status = _weighted_choice(status_plan)

        # Recency-weighted creation over the last 120 days.
        age_days = int(120 * (RNG.random() ** 1.7))
        age_days = min(age_days, 118)
        created = now - timedelta(days=age_days, hours=RNG.randint(0, 23), minutes=RNG.randint(0, 59))
        resolved_at = None
        assigned_to = None
        department = geo.DEPARTMENTS[category]
        resolution_note = None

        if status in ("assigned", "in_progress", "resolved"):
            assigned_to = RNG.choice(officer_ids)
        if status == "resolved":
            speed = {"critical": RNG.randint(6, 30), "high": RNG.randint(12, 52),
                     "medium": RNG.randint(20, 84), "low": RNG.randint(30, 120)}[severity]
            # Keep a believable tail: most within SLA, some late.
            if RNG.random() < 0.24:
                speed = int(speed * RNG.uniform(1.25, 2.1))
            resolved_at = min(created + timedelta(hours=speed), now - timedelta(minutes=5))
            resolution_note = RNG.choice([
                "Patch repair completed with hot-mix asphalt; surface levelled and compacted.",
                "Waste cleared, spot disinfected and bin schedule adjusted for this street.",
                "Fitting replaced and circuit tested; area verified at night.",
                "Drain desilted, flow restored and photographed after clearance.",
                "Valve repaired by BWSSB crew; supply pressure normalised.",
                "Signal controller reset and timing plan retuned for peak volume.",
                "Ward engineer inspected and closed the work order.",
            ])
        elif status == "rejected":
            resolution_note = "Duplicate of an existing work order; merged after field verification."

        if status == "submitted":
            department = None

        complaint = Complaint(
            ref=_ref("UBX", 1001 + i), user_id=RNG.choice(citizen_users).id, category=category,
            title=title, description=description, lat=lat, lng=lng,
            address=f"{RNG.choice(['1st', '2nd', '3rd', '4th', '5th', '8th', '12th', '18th'])} "
                    f"{RNG.choice(['Main', 'Cross', 'Block', 'Stage'])} Road, {ward.name}",
            ward=ward.name, severity=severity, status=status,
            priority={"critical": 1, "high": 2, "medium": 3, "low": 4}[severity],
            department=department, assigned_to=assigned_to, resolution_note=resolution_note,
            sla_hours=geo.SLA_HOURS[severity], created_at=created,
            updated_at=resolved_at or created + timedelta(hours=RNG.randint(1, 20)),
            resolved_at=resolved_at,
        )
        db.session.add(complaint)
        created_complaints.append(complaint)
    db.session.flush()

    # Waste reports derived from garbage complaints (same citizen journey).
    garbage = [c for c in created_complaints if c.category == "garbage"]
    for i, c in enumerate(garbage[:42]):
        db.session.add(WasteReport(
            ref=_ref("WST", 5001 + i), user_id=c.user_id, complaint_id=c.id,
            waste_type=RNG.choice(["mixed", "wet", "dry", "construction", "hazardous"]),
            severity=c.severity, lat=c.lat, lng=c.lng, ward=c.ward, address=c.address,
            status="collected" if c.status == "resolved" else "reported",
            created_at=c.created_at,
        ))

    for w in wards:
        for day in range(7):
            db.session.add(WasteSchedule(
                ward=w.name, day_of_week=day,
                window=RNG.choice(["06:00 – 10:00", "10:00 – 13:00", "14:00 – 18:00"]),
                stream=RNG.choice(["wet", "dry", "mixed", "mixed"]),
                vehicle=f"KA-01-AB-{1201 + (wards.index(w) % 8)}",
                status="scheduled",
            ))
    for v in geo.WASTE_VEHICLES:
        db.session.add(WasteVehicle(**v))

    # ── Emergency requests ────────────────────────────────────────────────
    em_templates = {
        "medical": ["Cardiac emergency reported at a residential block", "Road accident with two injured riders",
                    "Senior citizen collapsed at a bus stop"],
        "fire": ["Kitchen fire in an apartment", "Short circuit smoke in a commercial basement",
                 "Dry grass fire near a vacant plot"],
        "police": ["Chain snatching reported near the junction", "Public dispute outside a market",
                   "Suspicious abandoned vehicle"],
        "accident": ["Two-wheeler skidded on a damaged patch", "Minor collision at a signal junction"],
        "disaster": ["Tree uprooted across the road after heavy wind", "Waterlogging trapped a car in the underpass"],
    }
    em_status_plan = [("closed", 0.42), ("on_scene", 0.16), ("en_route", 0.14), ("dispatched", 0.14), ("open", 0.14)]
    for i in range(18):
        kind = RNG.choices(list(em_templates.keys()), weights=[0.4, 0.2, 0.22, 0.13, 0.05])[0]
        ward = RNG.choice(list(ward_by_name.values()))
        lat, lng = _ward_offset(ward, 0.01)
        status = _weighted_choice(em_status_plan)
        created = now - timedelta(days=RNG.randint(0, 20), hours=RNG.randint(0, 23))
        unit = next((u for u in geo.EMERGENCY_UNITS if u["kind"] == {"medical": "ambulance", "fire": "fire",
                                                                      "police": "police", "accident": "ambulance",
                                                                      "disaster": "disaster"}[kind]), None)
        db.session.add(EmergencyRequest(
            ref=_ref("EMR", 3001 + i), user_id=RNG.choice(citizen_users).id, type=kind,
            lat=lat, lng=lng, address=f"Near {ward.name} main road",
            description=RNG.choice(em_templates[kind]),
            priority=RNG.choice(["high", "high", "critical", "medium"]),
            status=status, unit_callsign=unit["callsign"] if unit and status != "open" else None,
            eta_min=RNG.randint(4, 18) if status in ("dispatched", "en_route", "on_scene") else None,
            created_at=created,
            dispatched_at=created + timedelta(minutes=RNG.randint(2, 8)) if status != "open" else None,
            resolved_at=created + timedelta(minutes=RNG.randint(25, 90)) if status == "closed" else None,
            updated_at=created + timedelta(minutes=RNG.randint(10, 90)),
        ))

    # ── Notifications ─────────────────────────────────────────────────────
    demo_citizen = next(u for u in users if u.email == "citizen@uribinix.in")
    own = [c for c in created_complaints if c.user_id == demo_citizen.id][:6]
    for c in own:
        db.session.add(Notification(
            user_id=demo_citizen.id,
            title=f"{c.ref} · {c.status.replace('_', ' ').title()}",
            message=f"Your report “{c.title}” is now {c.status.replace('_', ' ')}."
                    + (f" Assigned to {c.department}." if c.department else ""),
            level="success" if c.status == "resolved" else "info",
            link=f"/complaints/{c.id}", is_read=RNG.random() < 0.4,
            created_at=c.updated_at,
        ))
    broadcasts = [
        ("Ward 151 road resurfacing begins Monday", "Koramangala 80ft Road will be resurfaced in phases; expect night-time diversions.", "warning", "/city-twin"),
        ("Monsoon advisory: 14 vulnerable underpasses monitored", "BBMP control room is tracking storm-water levels across the city.", "critical", "/waste"),
        ("RoadTrace model updated", "Pothole inference pipeline v1.2 deployed with improved low-light segmentation.", "success", "/roadtrace"),
        ("Bus route 500D timetable revised", "Additional services added between Silk Board and Majestic during peak hours.", "info", "/bus"),
        ("Waste segregation drive in your ward", "Two-bin segregation awareness drive this Saturday at the ward office.", "info", "/waste"),
    ]
    for title, msg, level, link in broadcasts:
        db.session.add(Notification(title=title, message=msg, level=level, link=link,
                                    is_read=False, created_at=now - timedelta(hours=RNG.randint(1, 40))))

    # ── Activity log ──────────────────────────────────────────────────────
    recent = sorted(created_complaints, key=lambda c: c.created_at, reverse=True)[:14]
    for c in recent:
        db.session.add(ActivityLog(
            actor_id=c.user_id, actor_name=c.citizen.name, action="complaint.created",
            entity="complaint", entity_id=c.id, detail=f"{c.ref} · {c.title[:70]}",
            created_at=c.created_at, ip="10.20.0." + str(RNG.randint(10, 90)),
        ))
        if c.status in ("assigned", "in_progress"):
            db.session.add(ActivityLog(
                actor_id=admin.id, actor_name=admin.name, action="complaint.assigned",
                entity="complaint", entity_id=c.id,
                detail=f"{c.ref} assigned to {c.department}",
                created_at=c.created_at + timedelta(hours=RNG.randint(1, 8)),
                ip="10.20.0.5",
            ))
        if c.resolved_at:
            db.session.add(ActivityLog(
                actor_id=admin.id, actor_name=admin.name, action="complaint.resolved",
                entity="complaint", entity_id=c.id, detail=f"{c.ref} closed with photo evidence",
                created_at=c.resolved_at, ip="10.20.0.5",
            ))
    db.session.add(ActivityLog(actor_id=admin.id, actor_name=admin.name, action="system.seed",
                               entity="system", detail="Demo dataset initialised for Bengaluru command centre",
                               created_at=now - timedelta(days=120), ip="127.0.0.1"))

    db.session.commit()
    return {
        "seeded": True,
        "users": len(users),
        "complaints": len(created_complaints),
        "wards": len(wards),
        "routes": len(routes),
    }
