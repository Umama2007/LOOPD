"""
Authentication and authorization helpers.

Centralizes:
- current-user lookup from the Flask session
- login-required / role-required decorators
- tenant membership + permission checks

Backend authorization is always enforced here — the frontend never
decides what a user is allowed to do.
"""
import re
from functools import wraps

from flask import jsonify, session

from models import db
from models.membership import Membership
from models.user import User

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Role hierarchy: higher number = more privilege
ROLE_RANK = {"viewer": 0, "member": 1, "admin": 2, "owner": 3}


def is_valid_email(email: str) -> bool:
    return bool(email) and bool(EMAIL_RE.match(email.strip()))


def is_valid_password(password: str) -> bool:
    return bool(password) and len(password) >= 8


def get_current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    return db.session.get(User, user_id)


def get_membership(user_id: int, organization_id: int):
    return Membership.query.filter_by(
        user_id=user_id, organization_id=organization_id
    ).first()


def error_response(message, status=400, code=None):
    payload = {"success": False, "message": message}
    if code:
        payload["code"] = code
    return jsonify(payload), status


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return error_response("Authentication required.", 401)
        kwargs_or_g = wrapper
        return fn(user, *args, **kwargs)

    return wrapper


def membership_required(min_role="viewer"):
    """
    Decorator for routes with an `org_id` (or `organization_id`) kwarg.
    Ensures the current user is authenticated, is a member of that
    organization, and holds at least `min_role`. Injects (user, membership).
    """

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user()
            if not user:
                return error_response("Authentication required.", 401)

            org_id = kwargs.get("org_id") or kwargs.get("organization_id")
            if org_id is None:
                return error_response("Organization not specified.", 400)

            membership = get_membership(user.id, org_id)
            if not membership:
                return error_response("You do not have access to this workspace.", 403)

            if ROLE_RANK.get(membership.role, -1) < ROLE_RANK.get(min_role, 99):
                return error_response(
                    "You do not have permission to perform this action.", 403
                )

            return fn(user, membership, *args, **kwargs)

        return wrapper

    return decorator
