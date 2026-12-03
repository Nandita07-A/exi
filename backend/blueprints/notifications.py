from flask import Blueprint, g, jsonify, request

from extensions import db
from models import Notification
from security import auth_required, current_user, error_response

notifications_bp = Blueprint("notifications", __name__)


@notifications_bp.get("/notifications")
@auth_required
def list_notifications():
    user = current_user()
    limit = min(int(request.args.get("limit", 30)), 100)
    rows = Notification.query.filter(
        (Notification.user_id == user.id) | (Notification.user_id.is_(None))
    ).order_by(Notification.created_at.desc()).limit(limit).all()
    unread = Notification.query.filter(
        (Notification.user_id == user.id) | (Notification.user_id.is_(None)),
        Notification.is_read.is_(False),
    ).count()
    return jsonify({"items": [n.to_dict() for n in rows], "unread": unread})


@notifications_bp.patch("/notifications/<int:notification_id>")
@auth_required
def mark_read(notification_id):
    user = current_user()
    note = db.session.get(Notification, notification_id)
    if not note:
        return error_response("Notification not found", 404)
    if note.user_id not in (None, user.id):
        return error_response("Not your notification", 403)
    note.is_read = True
    db.session.commit()
    return jsonify(note.to_dict())


@notifications_bp.post("/notifications/read-all")
@auth_required
def mark_all_read():
    user = current_user()
    Notification.query.filter(
        (Notification.user_id == user.id) | (Notification.user_id.is_(None))
    ).update({"is_read": True}, synchronize_session=False)
    db.session.commit()
    return jsonify({"ok": True})
