from flask import Blueprint, g, jsonify, request
from sqlalchemy import func, or_

from data import bengaluru as geo
from extensions import db
from models import ActivityLog, Complaint, Role, User
from security import (auth_required, current_user, error_response, log_activity,
                      roles_required, validate_email)
from services.metrics import kpis, ward_stats

admin_bp = Blueprint("admin", __name__)


@admin_bp.get("/admin/stats")
@roles_required("admin", "officer")
def stats():
    users = User.query.all()
    by_role = {}
    for u in users:
        by_role[u.role_name] = by_role.get(u.role_name, 0) + 1
    officers = []
    for u in users:
        if u.role_name not in ("officer", "admin"):
            continue
        assigned = Complaint.query.filter_by(assigned_to=u.id).count()
        open_count = Complaint.query.filter(
            Complaint.assigned_to == u.id,
            Complaint.status.in_(("submitted", "verified", "assigned", "in_progress")),
        ).count()
        officers.append({
            "id": u.id, "name": u.name, "email": u.email, "role": u.role_name,
            "department": u.department, "ward": u.ward, "assigned": assigned,
            "open": open_count, "isActive": u.is_active,
            "lastLoginAt": u.last_login_at.isoformat() if u.last_login_at else None,
        })
    return jsonify({
        "kpis": kpis(),
        "users": {"total": len(users), "byRole": by_role},
        "officers": officers,
        "wards": ward_stats()[:8],
        "system": {
            "database": current_app_db_label(),
            "city": geo.CITY["name"],
            "dataMode": "demonstration dataset",
        },
    })


def current_app_db_label() -> str:
    from flask import current_app
    uri = current_app.config["SQLALCHEMY_DATABASE_URI"]
    return "mysql" if uri.startswith("mysql") else "sqlite (development)"


@admin_bp.get("/admin/users")
@roles_required("admin")
def list_users():
    q = (request.args.get("q") or "").strip()
    role = request.args.get("role")
    query = User.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(User.name.ilike(like), User.email.ilike(like), User.ward.ilike(like)))
    if role and role != "all":
        query = query.join(User.role).filter(Role.name == role)
    rows = query.order_by(User.created_at.desc()).all()
    return jsonify({"items": [u.to_dict(private=True) for u in rows], "total": len(rows),
                    "roles": [r.to_dict() for r in Role.query.all()]})


@admin_bp.post("/admin/users")
@roles_required("admin")
def create_user():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or "Urbinix@2026"
    role_name = data.get("role", "officer")
    errors = {}
    if len(name) < 2:
        errors["name"] = "Enter a name."
    if not validate_email(email):
        errors["email"] = "Enter a valid email."
    if len(password) < 8:
        errors["password"] = "Minimum 8 characters."
    role = Role.query.filter_by(name=role_name).first()
    if not role:
        errors["role"] = "Unknown role."
    if User.query.filter_by(email=email).first():
        errors["email"] = "Email already registered."
    if errors:
        return error_response("Fix the highlighted fields", 422, errors)
    user = User(name=name, email=email, phone=(data.get("phone") or "")[:20], role_id=role.id,
                department=data.get("department"), ward=data.get("ward"),
                avatar_color="#00D4FF", is_active=True)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    log_activity("admin.user_created", "user", user.id, f"{user.email} as {role_name}")
    db.session.commit()
    return jsonify(user.to_dict(private=True)), 201


@admin_bp.patch("/admin/users/<int:user_id>")
@roles_required("admin")
def update_user(user_id):
    user = db.session.get(User, user_id)
    if not user:
        return error_response("User not found", 404)
    actor = current_user()
    data = request.get_json(silent=True) or {}
    if user.id == actor.id and data.get("isActive") is False:
        return error_response("You cannot deactivate your own account", 409)
    if "isActive" in data:
        user.is_active = bool(data["isActive"])
    if "role" in data:
        role = Role.query.filter_by(name=data["role"]).first()
        if not role:
            return error_response("Unknown role", 422)
        if user.id == actor.id and role.name != "admin":
            return error_response("You cannot remove your own admin role", 409)
        user.role_id = role.id
    if "department" in data:
        user.department = data["department"]
    if "ward" in data:
        user.ward = data["ward"]
    if "name" in data and len((data["name"] or "").strip()) >= 2:
        user.name = data["name"].strip()
    log_activity("admin.user_updated", "user", user.id, f"Updated {user.email}")
    db.session.commit()
    return jsonify(user.to_dict(private=True))


@admin_bp.get("/admin/activity")
@roles_required("admin", "officer")
def activity():
    limit = min(int(request.args.get("limit", 50)), 200)
    rows = ActivityLog.query.order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return jsonify({"items": [r.to_dict() for r in rows]})


@admin_bp.get("/admin/roles")
@roles_required("admin", "officer")
def roles():
    return jsonify({"items": [r.to_dict() for r in Role.query.all()]})


@admin_bp.get("/admin/load")
@roles_required("admin", "officer")
def load():
    rows = db.session.query(Complaint.ward, func.count(Complaint.id)).group_by(Complaint.ward).all()
    return jsonify({"byWard": [{"ward": w, "count": c} for w, c in rows]})
