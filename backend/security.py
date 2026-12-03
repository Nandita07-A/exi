"""JWT authentication, role guards and API helpers."""
from __future__ import annotations

import functools
import re
from datetime import datetime, timedelta, timezone

import jwt
from flask import current_app, g, jsonify, request

from extensions import db
from models import ActivityLog, User

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400, details=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.details = details


def error_response(message: str, status: int = 400, details=None):
    payload = {"error": message, "status": status}
    if details:
        payload["details"] = details
    return jsonify(payload), status


def issue_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "role": user.role_name,
        "email": user.email,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=current_app.config["JWT_EXPIRES_HOURS"])).timestamp()),
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


def _decode(token: str) -> dict:
    try:
        return jwt.decode(token, current_app.config["SECRET_KEY"], algorithms=["HS256"])
    except jwt.ExpiredSignatureError as exc:
        raise ApiError("Session expired, please sign in again", 401) from exc
    except jwt.InvalidTokenError as exc:
        raise ApiError("Invalid authentication token", 401) from exc


def _user_from_request() -> User | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    payload = _decode(header[7:].strip())
    user = db.session.get(User, int(payload["sub"]))
    if not user or not user.is_active:
        raise ApiError("Account is not active", 401)
    return user


def auth_required(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        g.current_user = _user_from_request()
        if g.current_user is None:
            return error_response("Authentication required", 401)
        return fn(*args, **kwargs)
    return wrapper


def optional_auth(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            g.current_user = _user_from_request()
        except ApiError:
            g.current_user = None
        return fn(*args, **kwargs)
    return wrapper


def roles_required(*roles: str):
    def decorator(fn):
        @functools.wraps(fn)
        @auth_required
        def wrapper(*args, **kwargs):
            if g.current_user.role_name not in roles:
                return error_response("You do not have permission to perform this action", 403)
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def current_user() -> User:
    return g.get("current_user")


def validate_email(email: str) -> bool:
    return bool(EMAIL_RE.match((email or "").strip()))


def log_activity(action: str, entity: str | None = None, entity_id: int | None = None,
                 detail: str | None = None, user: User | None = None) -> None:
    actor = user or g.get("current_user")
    db.session.add(ActivityLog(
        actor_id=actor.id if actor else None,
        actor_name=actor.name if actor else "system",
        action=action, entity=entity, entity_id=entity_id, detail=detail,
        ip=request.remote_addr,
    ))
