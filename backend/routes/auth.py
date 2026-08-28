from flask import Blueprint, jsonify, request, session

from models import db
from models.user import User
from services.auth_service import (
    error_response,
    get_current_user,
    is_valid_email,
    is_valid_password,
    login_required,
)

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    confirm = data.get("confirmPassword") or ""

    if not name:
        return error_response("Full name is required.")
    if not is_valid_email(email):
        return error_response("Please enter a valid email address.")
    if not is_valid_password(password):
        return error_response("Password must be at least 8 characters long.")
    if password != confirm:
        return error_response("Passwords do not match.")

    if User.query.filter_by(email=email).first():
        return error_response("An account with this email already exists.", 409)

    user = User(name=name, email=email)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    session.clear()
    session.permanent = True
    session["user_id"] = user.id

    return jsonify({"success": True, "message": "Account created successfully.", "user": user.to_dict()}), 201


@bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return error_response("Email and password are required.")

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return error_response("Invalid email or password.", 401)

    session.clear()
    session.permanent = True
    session["user_id"] = user.id

    return jsonify({"success": True, "message": "Welcome back!", "user": user.to_dict()})


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"success": True, "message": "Logged out successfully."})


@bp.get("/me")
def me():
    user = get_current_user()
    if not user:
        return error_response("Not authenticated.", 401)
    return jsonify({"success": True, "user": user.to_dict()})
