from flask import Blueprint, jsonify, request

from models import db
from models.notification import Notification
from services.auth_service import error_response, get_current_user

bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@bp.get("")
def list_notifications():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    query = Notification.query.filter_by(user_id=user.id)
    if request.args.get("unread") == "true":
        query = query.filter_by(is_read=False)

    notifications = query.order_by(Notification.created_at.desc()).limit(100).all()
    unread_count = Notification.query.filter_by(user_id=user.id, is_read=False).count()

    return jsonify({
        "success": True,
        "notifications": [n.to_dict() for n in notifications],
        "unreadCount": unread_count,
    })


@bp.put("/<int:notification_id>/read")
def mark_read(notification_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    n = db.session.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        return error_response("Notification not found.", 404)

    n.is_read = True
    db.session.commit()
    return jsonify({"success": True, "message": "Notification marked as read."})


@bp.put("/read-all")
def mark_all_read():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    Notification.query.filter_by(user_id=user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return jsonify({"success": True, "message": "All notifications marked as read."})


@bp.delete("/<int:notification_id>")
def delete_notification(notification_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    n = db.session.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        return error_response("Notification not found.", 404)

    db.session.delete(n)
    db.session.commit()
    return jsonify({"success": True, "message": "Notification deleted."})
