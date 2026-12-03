"""URBINIX relational schema.

Tables: roles, users, wards, locations, civic_complaints, pothole_detections,
uploaded_images, bus_routes, bus_stops, bus_vehicles, emergency_units,
emergency_requests, waste_reports, waste_schedules, waste_vehicles,
notifications, activity_logs.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone

from werkzeug.security import check_password_hash, generate_password_hash

from extensions import db


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Role(db.Model):
    __tablename__ = "roles"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(32), unique=True, nullable=False)
    description = db.Column(db.String(255))
    users = db.relationship("User", back_populates="role")

    def to_dict(self):
        return {"id": self.id, "name": self.name, "description": self.description}


class User(TimestampMixin, db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(190), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(20))
    password_hash = db.Column(db.String(255), nullable=False)
    role_id = db.Column(db.Integer, db.ForeignKey("roles.id"), nullable=False)
    department = db.Column(db.String(80))
    ward = db.Column(db.String(80))
    avatar_color = db.Column(db.String(16), default="#00D4FF")
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    last_login_at = db.Column(db.DateTime(timezone=True))

    role = db.relationship("Role", back_populates="users")
    complaints = db.relationship("Complaint", back_populates="citizen", foreign_keys="Complaint.user_id")

    def set_password(self, raw: str) -> None:
        self.password_hash = generate_password_hash(raw, method="scrypt")

    def check_password(self, raw: str) -> bool:
        return check_password_hash(self.password_hash, raw)

    @property
    def role_name(self) -> str:
        return self.role.name if self.role else "citizen"

    def to_dict(self, private: bool = False):
        data = {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role_name,
            "department": self.department,
            "ward": self.ward,
            "avatarColor": self.avatar_color,
            "isActive": self.is_active,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "lastLoginAt": self.last_login_at.isoformat() if self.last_login_at else None,
        }
        if private:
            data["phone"] = self.phone
        return data


class Ward(db.Model):
    __tablename__ = "wards"
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(16), unique=True, nullable=False)
    name = db.Column(db.String(80), nullable=False, index=True)
    zone = db.Column(db.String(40))
    population = db.Column(db.Integer, default=0)
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)

    def to_dict(self):
        return {
            "id": self.id, "code": self.code, "name": self.name, "zone": self.zone,
            "population": self.population, "lat": self.lat, "lng": self.lng,
        }


class Location(db.Model):
    """Geo-referenced city assets / landmarks used by the digital twin and maps."""
    __tablename__ = "locations"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    kind = db.Column(db.String(32), nullable=False, index=True)  # landmark|park|transit|hospital|government|stadium
    lat = db.Column(db.Float, nullable=False, index=True)
    lng = db.Column(db.Float, nullable=False, index=True)
    ward = db.Column(db.String(80))
    description = db.Column(db.String(400))
    height_m = db.Column(db.Float)
    footprint_m = db.Column(db.Float)
    source = db.Column(db.String(120), default="OSM-derived (approximate)")

    def to_dict(self):
        return {
            "id": self.id, "name": self.name, "kind": self.kind, "lat": self.lat, "lng": self.lng,
            "ward": self.ward, "description": self.description,
            "heightM": self.height_m, "footprintM": self.footprint_m, "source": self.source,
        }


class UploadedImage(TimestampMixin, db.Model):
    __tablename__ = "uploaded_images"
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(180), unique=True, nullable=False)
    original_name = db.Column(db.String(255))
    mime = db.Column(db.String(60), nullable=False)
    size_bytes = db.Column(db.Integer, nullable=False)
    sha256 = db.Column(db.String(64), index=True)
    width = db.Column(db.Integer)
    height = db.Column(db.Integer)
    uploaded_by = db.Column(db.Integer, db.ForeignKey("users.id"))
    annotated_filename = db.Column(db.String(180))

    def url(self) -> str:
        return f"/uploads/{self.filename}"

    def to_dict(self):
        return {
            "id": self.id, "url": self.url(),
            "annotatedUrl": f"/uploads/{self.annotated_filename}" if self.annotated_filename else None,
            "originalName": self.original_name, "mime": self.mime, "sizeBytes": self.size_bytes,
            "width": self.width, "height": self.height,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }


class Complaint(TimestampMixin, db.Model):
    __tablename__ = "civic_complaints"
    id = db.Column(db.Integer, primary_key=True)
    ref = db.Column(db.String(24), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    category = db.Column(db.String(32), nullable=False, index=True)  # pothole|garbage|streetlight|drainage|water|traffic|other
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text)
    lat = db.Column(db.Float, nullable=False, index=True)
    lng = db.Column(db.Float, nullable=False, index=True)
    address = db.Column(db.String(255))
    ward = db.Column(db.String(80), index=True)
    severity = db.Column(db.String(16), default="medium", index=True)  # low|medium|high|critical
    status = db.Column(db.String(24), default="submitted", nullable=False, index=True)
    # submitted|verified|assigned|in_progress|resolved|rejected
    priority = db.Column(db.Integer, default=3)  # 1 highest
    department = db.Column(db.String(80))
    assigned_to = db.Column(db.Integer, db.ForeignKey("users.id"))
    resolution_note = db.Column(db.Text)
    image_url = db.Column(db.String(255))
    image_id = db.Column(db.Integer, db.ForeignKey("uploaded_images.id"))
    detection_id = db.Column(db.Integer, db.ForeignKey("pothole_detections.id"))
    sla_hours = db.Column(db.Integer, default=72)
    resolved_at = db.Column(db.DateTime(timezone=True))

    citizen = db.relationship("User", back_populates="complaints", foreign_keys=[user_id])
    assignee = db.relationship("User", foreign_keys=[assigned_to])

    def to_dict(self, detail: bool = False):
        data = {
            "id": self.id, "ref": self.ref, "category": self.category, "title": self.title,
            "lat": self.lat, "lng": self.lng, "address": self.address, "ward": self.ward,
            "severity": self.severity, "status": self.status, "priority": self.priority,
            "department": self.department, "imageUrl": self.image_url,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
            "resolvedAt": self.resolved_at.isoformat() if self.resolved_at else None,
            "slaHours": self.sla_hours,
            "citizen": self.citizen.name if self.citizen else None,
            "assignee": self.assignee.name if self.assignee else None,
            "assignedTo": self.assigned_to,
        }
        if detail:
            data["description"] = self.description
            data["resolutionNote"] = self.resolution_note
            data["detectionId"] = self.detection_id
            data["imageId"] = self.image_id
            data["ageHours"] = round((utcnow() - self.created_at.replace(tzinfo=timezone.utc)).total_seconds() / 3600, 1) if self.created_at else None
        return data


class PotholeDetection(TimestampMixin, db.Model):
    __tablename__ = "pothole_detections"
    id = db.Column(db.Integer, primary_key=True)
    ref = db.Column(db.String(24), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), index=True)
    image_id = db.Column(db.Integer, db.ForeignKey("uploaded_images.id"))
    engine = db.Column(db.String(64), nullable=False)
    model_version = db.Column(db.String(64))
    is_trained_model = db.Column(db.Boolean, default=False)
    pothole_count = db.Column(db.Integer, default=0)
    max_confidence = db.Column(db.Float, default=0)
    severity = db.Column(db.String(16), default="low")
    detections_json = db.Column(db.Text)
    lat = db.Column(db.Float)
    lng = db.Column(db.Float)
    address = db.Column(db.String(255))
    complaint_id = db.Column(db.Integer, db.ForeignKey("civic_complaints.id"))
    processing_ms = db.Column(db.Integer)
    image = db.relationship("UploadedImage")

    @property
    def detections(self):
        try:
            return json.loads(self.detections_json or "[]")
        except json.JSONDecodeError:
            return []

    def to_dict(self):
        return {
            "id": self.id, "ref": self.ref, "engine": self.engine, "modelVersion": self.model_version,
            "isTrainedModel": self.is_trained_model, "potholeCount": self.pothole_count,
            "maxConfidence": round(self.max_confidence, 3), "severity": self.severity,
            "detections": self.detections, "lat": self.lat, "lng": self.lng,
            "address": self.address, "complaintId": self.complaint_id,
            "processingMs": self.processing_ms,
            "imageUrl": self.image.url() if self.image else None,
            "annotatedUrl": f"/uploads/{self.image.annotated_filename}" if self.image and self.image.annotated_filename else None,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }


class BusRoute(db.Model):
    __tablename__ = "bus_routes"
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(16), unique=True, nullable=False, index=True)
    name = db.Column(db.String(180), nullable=False)
    operator = db.Column(db.String(40), default="BMTC")
    origin = db.Column(db.String(120))
    destination = db.Column(db.String(120))
    fare_min = db.Column(db.Integer, default=10)
    fare_max = db.Column(db.Integer, default=35)
    distance_km = db.Column(db.Float)
    frequency_min = db.Column(db.Integer)
    service_hours = db.Column(db.String(60), default="05:00 – 23:00")
    path_json = db.Column(db.Text)  # [[lat,lng],...]
    color = db.Column(db.String(16), default="#00D4FF")
    source = db.Column(db.String(120), default="BMTC open timetable (demo extract)")

    @property
    def path(self):
        try:
            return json.loads(self.path_json or "[]")
        except json.JSONDecodeError:
            return []

    def to_dict(self, with_path: bool = True):
        data = {
            "id": self.id, "code": self.code, "name": self.name, "operator": self.operator,
            "origin": self.origin, "destination": self.destination,
            "fareMin": self.fare_min, "fareMax": self.fare_max,
            "distanceKm": self.distance_km, "frequencyMin": self.frequency_min,
            "serviceHours": self.service_hours, "color": self.color, "source": self.source,
            "stops": [s.to_dict() for s in self.stops],
        }
        if with_path:
            data["path"] = self.path
        return data

    stops = db.relationship("BusStop", secondary="bus_stop_routes", back_populates="routes")


class BusStop(db.Model):
    __tablename__ = "bus_stops"
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(24), unique=True, nullable=False)
    name = db.Column(db.String(160), nullable=False, index=True)
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    ward = db.Column(db.String(80))
    routes = db.relationship("BusRoute", secondary="bus_stop_routes", back_populates="stops")

    def to_dict(self):
        return {
            "id": self.id, "code": self.code, "name": self.name, "lat": self.lat, "lng": self.lng,
            "ward": self.ward, "routes": [r.code for r in self.routes],
        }


bus_stop_routes = db.Table(
    "bus_stop_routes",
    db.Column("stop_id", db.Integer, db.ForeignKey("bus_stops.id"), primary_key=True),
    db.Column("route_id", db.Integer, db.ForeignKey("bus_routes.id"), primary_key=True),
)


class BusVehicle(db.Model):
    __tablename__ = "bus_vehicles"
    id = db.Column(db.Integer, primary_key=True)
    vehicle_no = db.Column(db.String(24), unique=True, nullable=False)
    route_id = db.Column(db.Integer, db.ForeignKey("bus_routes.id"), nullable=False)
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    occupancy_pct = db.Column(db.Integer, default=40)
    status = db.Column(db.String(24), default="in_service")
    source = db.Column(db.String(60), default="simulated")  # last live feed wins
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    route = db.relationship("BusRoute")

    def to_dict(self):
        return {
            "id": self.id, "vehicleNo": self.vehicle_no, "routeCode": self.route.code if self.route else None,
            "routeName": self.route.name if self.route else None, "routeColor": self.route.color if self.route else None,
            "lat": self.lat, "lng": self.lng, "occupancyPct": self.occupancy_pct, "status": self.status,
            "source": self.source, "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
        }


class EmergencyUnit(db.Model):
    __tablename__ = "emergency_units"
    id = db.Column(db.Integer, primary_key=True)
    callsign = db.Column(db.String(24), unique=True, nullable=False)
    kind = db.Column(db.String(24), nullable=False, index=True)  # ambulance|fire|police|disaster
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    base = db.Column(db.String(120))
    status = db.Column(db.String(24), default="available")
    contact = db.Column(db.String(40))
    source = db.Column(db.String(60), default="simulated")

    def to_dict(self):
        return {
            "id": self.id, "callsign": self.callsign, "kind": self.kind, "lat": self.lat, "lng": self.lng,
            "base": self.base, "status": self.status, "contact": self.contact, "source": self.source,
        }


class EmergencyRequest(TimestampMixin, db.Model):
    __tablename__ = "emergency_requests"
    id = db.Column(db.Integer, primary_key=True)
    ref = db.Column(db.String(24), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    type = db.Column(db.String(24), nullable=False)  # medical|fire|police|accident|disaster
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    address = db.Column(db.String(255))
    description = db.Column(db.Text)
    priority = db.Column(db.String(16), default="high")
    status = db.Column(db.String(24), default="open", index=True)  # open|dispatched|en_route|on_scene|closed
    unit_callsign = db.Column(db.String(24))
    eta_min = db.Column(db.Integer)
    dispatched_at = db.Column(db.DateTime(timezone=True))
    resolved_at = db.Column(db.DateTime(timezone=True))
    is_demo = db.Column(db.Boolean, default=True)

    def to_dict(self):
        return {
            "id": self.id, "ref": self.ref, "type": self.type, "lat": self.lat, "lng": self.lng,
            "address": self.address, "description": self.description, "priority": self.priority,
            "status": self.status, "unit": self.unit_callsign, "etaMin": self.eta_min,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "dispatchedAt": self.dispatched_at.isoformat() if self.dispatched_at else None,
            "resolvedAt": self.resolved_at.isoformat() if self.resolved_at else None,
            "isDemo": self.is_demo,
        }


class WasteReport(TimestampMixin, db.Model):
    __tablename__ = "waste_reports"
    id = db.Column(db.Integer, primary_key=True)
    ref = db.Column(db.String(24), unique=True, nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    complaint_id = db.Column(db.Integer, db.ForeignKey("civic_complaints.id"))
    waste_type = db.Column(db.String(32), default="mixed")  # mixed|wet|dry|hazardous|construction
    severity = db.Column(db.String(16), default="medium")
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    ward = db.Column(db.String(80))
    address = db.Column(db.String(255))
    status = db.Column(db.String(24), default="reported")
    image_url = db.Column(db.String(255))

    def to_dict(self):
        return {
            "id": self.id, "ref": self.ref, "wasteType": self.waste_type, "severity": self.severity,
            "lat": self.lat, "lng": self.lng, "ward": self.ward, "address": self.address,
            "status": self.status, "imageUrl": self.image_url,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "complaintId": self.complaint_id,
        }


class WasteSchedule(db.Model):
    __tablename__ = "waste_schedules"
    id = db.Column(db.Integer, primary_key=True)
    ward = db.Column(db.String(80), nullable=False, index=True)
    day_of_week = db.Column(db.Integer, nullable=False)  # 0=Mon
    window = db.Column(db.String(40), default="06:00 – 10:00")
    stream = db.Column(db.String(32), default="mixed")
    vehicle = db.Column(db.String(24))
    status = db.Column(db.String(24), default="scheduled")

    def to_dict(self):
        return {
            "id": self.id, "ward": self.ward, "dayOfWeek": self.day_of_week, "window": self.window,
            "stream": self.stream, "vehicle": self.vehicle, "status": self.status,
        }


class WasteVehicle(db.Model):
    __tablename__ = "waste_vehicles"
    id = db.Column(db.Integer, primary_key=True)
    vehicle_no = db.Column(db.String(24), unique=True, nullable=False)
    ward = db.Column(db.String(80))
    lat = db.Column(db.Float, nullable=False)
    lng = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(24), default="collecting")
    fill_pct = db.Column(db.Integer, default=30)
    source = db.Column(db.String(60), default="simulated")
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    def to_dict(self):
        return {
            "id": self.id, "vehicleNo": self.vehicle_no, "ward": self.ward, "lat": self.lat, "lng": self.lng,
            "status": self.status, "fillPct": self.fill_pct, "source": self.source,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
        }


class Notification(db.Model):
    __tablename__ = "notifications"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), index=True)  # null = broadcast
    title = db.Column(db.String(160), nullable=False)
    message = db.Column(db.String(400))
    level = db.Column(db.String(16), default="info")  # info|success|warning|critical
    link = db.Column(db.String(120))
    is_read = db.Column(db.Boolean, default=False, index=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self):
        return {
            "id": self.id, "title": self.title, "message": self.message, "level": self.level,
            "link": self.link, "isRead": self.is_read,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }


class ActivityLog(db.Model):
    __tablename__ = "activity_logs"
    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    actor_name = db.Column(db.String(120))
    action = db.Column(db.String(80), nullable=False)
    entity = db.Column(db.String(40))
    entity_id = db.Column(db.Integer)
    detail = db.Column(db.String(400))
    ip = db.Column(db.String(64))
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, index=True)

    def to_dict(self):
        return {
            "id": self.id, "actor": self.actor_name, "action": self.action, "entity": self.entity,
            "entityId": self.entity_id, "detail": self.detail,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }
