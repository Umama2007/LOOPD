from flask import Blueprint, jsonify, request

from models import db
from models.membership import Membership
from services.auth_service import (
    error_response,
    get_current_user,
    is_valid_password,
)

bp = Blueprint("users", __name__, url_prefix="/api/users")


@bp.get("/me/profile")
def profile():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    memberships = Membership.query.filter_by(user_id=user.id).all()
    data = user.to_dict()
    data["memberships"] = [m.to_dict(include_user=False, include_org=True) for m in memberships]
    return jsonify({"success": True, "user": data})


@bp.put("/me")
def update_profile():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    data = request.get_json(silent=True) or {}
    name = data.get("name")
    if name is not None:
        name = name.strip()
        if not name:
            return error_response("Name cannot be empty.")
        user.name = name

    if "avatarColor" in data and data["avatarColor"]:
        user.avatar_color = data["avatarColor"]

    db.session.commit()
    return jsonify({"success": True, "message": "Profile updated.", "user": user.to_dict()})


@bp.put("/me/password")
def update_password():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    data = request.get_json(silent=True) or {}
    current_password = data.get("currentPassword") or ""
    new_password = data.get("newPassword") or ""

    if not user.check_password(current_password):
        return error_response("Current password is incorrect.", 401)
    if not is_valid_password(new_password):
        return error_response("New password must be at least 8 characters long.")

    user.set_password(new_password)
    db.session.commit()
    return jsonify({"success": True, "message": "Password updated successfully."})
