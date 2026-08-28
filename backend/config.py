"""
LOOPD - Application configuration.

Loads settings from environment variables (via .env) with sane local
defaults so the app runs out of the box with `start.sh` / `start.bat`.
"""
import os
from datetime import timedelta

from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(os.path.dirname(BASE_DIR), ".env"))

DATA_DIR = os.path.join(BASE_DIR, "data")
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(UPLOAD_DIR, exist_ok=True)


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key-change-me-in-prod")

    # SQLite by default. Swapping DATABASE_URL to a Postgres URL is enough
    # to migrate later since all queries go through the SQLAlchemy ORM.
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", f"sqlite:///{os.path.join(DATA_DIR, 'loopd.db')}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    UPLOAD_FOLDER = UPLOAD_DIR
    MAX_CONTENT_LENGTH = 15 * 1024 * 1024  # 15 MB max upload size

    ALLOWED_EXTENSIONS = {
        "pdf", "png", "jpg", "jpeg", "webp", "gif",
        "doc", "docx", "xls", "xlsx", "zip", "txt", "csv",
    }

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    DEMO_SEED = os.environ.get("LOOPD_SEED_DEMO", "true").lower() == "true"
