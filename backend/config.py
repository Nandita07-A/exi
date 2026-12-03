"""Runtime configuration for the URBINIX API.

Every value is environment driven; nothing sensitive lives in source.
MySQL is the production target, SQLite is the zero-setup local fallback.
"""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent
load_dotenv(REPO_ROOT / ".env")


def _bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "uribinix-dev-only-secret-change-me")
    JWT_EXPIRES_HOURS = int(os.getenv("JWT_EXPIRES_HOURS", "12"))

    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL") or f"sqlite:///{BASE_DIR / 'instance' / 'uribinix.db'}"
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}

    MAX_CONTENT_LENGTH = int(os.getenv("MAX_UPLOAD_MB", "8")) * 1024 * 1024
    MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "8"))

    UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads"))).resolve()
    if not UPLOAD_DIR.is_absolute():
        UPLOAD_DIR = (REPO_ROOT / UPLOAD_DIR).resolve()

    AUTO_SEED = _bool(os.getenv("AUTO_SEED"), True)
    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "*")

    ROADTRACE_YOLO_WEIGHTS = os.getenv("ROADTRACE_YOLO_WEIGHTS", "")
    ROADTRACE_CONFIDENCE = float(os.getenv("ROADTRACE_CONFIDENCE", "0.35"))

    FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"

    @classmethod
    def is_mysql(cls) -> bool:
        return cls.SQLALCHEMY_DATABASE_URI.startswith("mysql")
