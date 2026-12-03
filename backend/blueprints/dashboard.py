from flask import Blueprint, g, jsonify

from security import optional_auth
from services.metrics import full_dashboard

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.get("/dashboard")
@optional_auth
def dashboard():
    user = g.get("current_user")
    return jsonify(full_dashboard(user.id if user else None))
