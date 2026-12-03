"""URBINIX API + single-origin static host for the React command centre."""
from __future__ import annotations

import os
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory
from sqlalchemy import text
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

from config import Config
from extensions import cors, db
from security import ApiError, error_response

from blueprints.admin import admin_bp
from blueprints.analytics import analytics_bp
from blueprints.auth import auth_bp
from blueprints.city import city_bp
from blueprints.complaints import complaints_bp
from blueprints.dashboard import dashboard_bp
from blueprints.emergency import emergency_bp
from blueprints.notifications import notifications_bp
from blueprints.roadtrace import roadtrace_bp
from blueprints.transit import transit_bp
from blueprints.waste import waste_bp
from services.detector import yolo_status
from services.seed import seed_if_empty


def create_app(config_overrides: dict | None = None) -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.from_object(Config)
    if config_overrides:
        app.config.update(config_overrides)

    Path(Config.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    (Config.UPLOAD_DIR / "models").mkdir(parents=True, exist_ok=True)
    (Path(__file__).resolve().parent / "instance").mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
                  supports_credentials=False, allow_headers=["Content-Type", "Authorization"])

    for bp in (auth_bp, dashboard_bp, complaints_bp, roadtrace_bp, transit_bp,
               emergency_bp, waste_bp, analytics_bp, admin_bp, city_bp, notifications_bp):
        app.register_blueprint(bp, url_prefix="/api")

    @app.get("/api/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
            db_ok = True
            db_error = None
        except Exception as exc:  # pragma: no cover
            db_ok = False
            db_error = str(exc)
        engine = yolo_status()
        return jsonify({
            "status": "ok" if db_ok else "degraded",
            "service": "uribinix-api",
            "version": "2.0.0",
            "database": "connected" if db_ok else "unavailable",
            "databaseEngine": "mysql" if Config.is_mysql() else "sqlite",
            "error": db_error,
            "inference": {
                "engine": "yolo" if engine["available"] else "opencv-heuristic",
                "trainedModel": engine["available"],
                "detail": engine["detail"],
            },
            "city": "Bengaluru",
        })

    @app.get("/api/meta")
    def meta():
        return jsonify({
            "project": "URBINIX",
            "team": "Code of Duty",
            "version": "2.0.0",
            "city": "Bengaluru, Karnataka",
            "authority": "BBMP (demo)",
            "dataProvenance": {
                "complaints": "Demonstration records seeded into the municipal database.",
                "transport": "Indicative BMTC route extract; vehicle positions simulated.",
                "emergency": "Unit and request records simulated for demonstration.",
                "waste": "Schedules and vehicle positions simulated.",
                "geography": "Approximate, OSM-derived landmark and road coordinates; not survey-grade.",
                "3d": "Illustrative procedural city model anchored to real coordinates — not an accurate digital twin.",
                "ai": "RoadTrace runs a real OpenCV pipeline; trained YOLO weights are optional and reported when absent.",
            },
            "modules": ["command", "city-twin", "roadtrace", "bus", "emergency", "waste",
                        "complaints", "admin", "analytics"],
        })

    @app.get("/uploads/<path:filename>")
    def uploaded_file(filename):
        return send_from_directory(app.config["UPLOAD_DIR"], filename, max_age=86400)

    # ── Static SPA (built frontend) ─────────────────────────────────────────
    dist = Path(app.config["FRONTEND_DIST"])

    @app.get("/")
    def index():
        if (dist / "index.html").exists():
            return send_from_directory(dist, "index.html")
        return jsonify({
            "service": "URBINIX API",
            "status": "running",
            "note": "Frontend build not found. Run `npm run build` in frontend/ "
                    "or use the Vite dev server on port 5173.",
            "api": "/api/health",
        })

    @app.get("/<path:path>")
    def spa(path: str):
        if path.startswith(("api/", "uploads/")):
            return error_response("Endpoint not found", 404)
        candidate = (dist / path).resolve()
        if dist.exists() and str(candidate).startswith(str(dist.resolve())) and candidate.is_file():
            return send_from_directory(dist, path)
        if (dist / "index.html").exists():
            return send_from_directory(dist, "index.html")
        return error_response("Not found", 404)

    # ── Error handling ─────────────────────────────────────────────────────
    @app.errorhandler(ApiError)
    def handle_api_error(exc: ApiError):
        return error_response(exc.message, exc.status, exc.details)

    @app.errorhandler(RequestEntityTooLarge)
    def handle_large(exc):
        return error_response(f"File exceeds the {Config.MAX_UPLOAD_MB} MB upload limit", 413)

    @app.errorhandler(HTTPException)
    def handle_http(exc: HTTPException):
        if request.path.startswith("/api/"):
            return error_response(exc.description or exc.name, exc.code or 500)
        return exc

    @app.errorhandler(Exception)
    def handle_unexpected(exc: Exception):  # pragma: no cover
        app.logger.exception("Unhandled error on %s", request.path)
        db.session.rollback()
        if request.path.startswith("/api/"):
            return error_response("Unexpected server error", 500)
        raise exc

    @app.cli.command("seed")
    def seed_command():
        print(seed_if_empty())

    with app.app_context():
        db.create_all()
        if app.config.get("AUTO_SEED"):
            result = seed_if_empty()
            if result.get("seeded"):
                app.logger.info("Seeded URBINIX demo dataset: %s", result)

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_ENV") == "development")
