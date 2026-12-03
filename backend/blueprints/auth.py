from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from data import bengaluru as geo
from extensions import db
from models import Notification, Role, User
from security import (ApiError, auth_required, current_user, error_response,
                      issue_token, log_activity, optional_auth, validate_email)

auth_bp = Blueprint("auth", __name__)


def _payload():
    return request.get_json(silent=True) or {}


@auth_bp.post("/auth/register")
def register():
    data = _payload()
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    phone = (data.get("phone") or "").strip()[:20]
    ward = (data.get("ward") or "").strip()
    errors = {}
    if len(name) < 2:
        errors["name"] = "Enter your full name."
    if not validate_email(email):
        errors["email"] = "Enter a valid email address."
    if len(password) < 8:
        errors["password"] = "Password must be at least 8 characters."
    if any(ch.isdigit() for ch in password) is False or any(ch.isalpha() for ch in password) is False:
        errors["password"] = "Use at least one letter and one number."
    if ward and ward not in {w["name"] for w in geo.WARDS}:
        errors["ward"] = "Select a valid ward."
    if errors:
        return error_response("Please fix the highlighted fields", 422, errors)

    if db.session.execute(select(User).where(User.email == email)).scalar_one_or_none():
        return error_response("An account with this email already exists", 409, {"email": "Email already registered."})

    citizen_role = db.session.execute(select(Role).where(Role.name == "citizen")).scalar_one()
    user = User(name=name, email=email, phone=phone, ward=ward, role_id=citizen_role.id,
                avatar_color="#00D4FF", last_login_at=datetime.now(timezone.utc))
    user.set_password(password)
    db.session.add(user)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        return error_response("An account with this email already exists", 409)

    db.session.add(Notification(
        user_id=user.id, title="Welcome to URBINIX",
        message="Track civic issues in your ward, report potholes with RoadTrace and follow bus, waste and emergency services.",
        level="success", link="/dashboard",
    ))
    g.current_user = user
    log_activity("auth.register", "user", user.id, f"Citizen account created for {email}", user=user)
    db.session.commit()

    return jsonify({"token": issue_token(user), "user": user.to_dict(private=True)}), 201


@auth_bp.post("/auth/login")
def login():
    data = _payload()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not email or not password:
        return error_response("Email and password are required", 422)
    user = db.session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if not user or not user.check_password(password):
        return error_response("Invalid email or password", 401)
    if not user.is_active:
        return error_response("This account has been deactivated. Contact the command centre.", 403)

    user.last_login_at = datetime.now(timezone.utc)
    g.current_user = user
    log_activity("auth.login", "user", user.id, f"{user.role_name} signed in", user=user)
    db.session.commit()
    return jsonify({"token": issue_token(user), "user": user.to_dict(private=True)})


@auth_bp.get("/auth/me")
@auth_required
def me():
    user = current_user()
    mine = {
        "reported": len(user.complaints),
        "resolved": sum(1 for c in user.complaints if c.status == "resolved"),
        "open": sum(1 for c in user.complaints if c.status in ("submitted", "verified", "assigned", "in_progress")),
    }
    return jsonify({"user": user.to_dict(private=True), "stats": mine,
                    "wards": geo.WARDS, "roles": [r.to_dict() for r in Role.query.all()]})


@auth_bp.patch("/auth/me")
@auth_required
def update_me():
    user = current_user()
    data = _payload()
    if "name" in data:
        name = (data.get("name") or "").strip()
        if len(name) < 2:
            return error_response("Name is too short", 422, {"name": "Enter your full name."})
        user.name = name
    if "phone" in data:
        user.phone = (data.get("phone") or "").strip()[:20]
    if "ward" in data:
        ward = (data.get("ward") or "").strip()
        if ward and ward not in {w["name"] for w in geo.WARDS}:
            return error_response("Unknown ward", 422, {"ward": "Select a valid ward."})
        user.ward = ward
    if "avatarColor" in data:
        color = (data.get("avatarColor") or "").strip()
        if len(color) == 7 and color.startswith("#"):
            user.avatar_color = color
    log_activity("profile.updated", "user", user.id, "Profile details updated")
    db.session.commit()
    return jsonify({"user": user.to_dict(private=True)})


@auth_bp.post("/auth/change-password")
@auth_required
def change_password():
    user = current_user()
    data = _payload()
    current = data.get("currentPassword") or ""
    new = data.get("newPassword") or ""
    if not user.check_password(current):
        return error_response("Current password is incorrect", 403, {"currentPassword": "Incorrect password."})
    if len(new) < 8 or not any(c.isdigit() for c in new) or not any(c.isalpha() for c in new):
        return error_response("New password must be at least 8 characters with letters and numbers", 422)
    user.set_password(new)
    log_activity("auth.password_changed", "user", user.id, "Password updated")
    db.session.commit()
    return jsonify({"ok": True, "message": "Password updated"})
