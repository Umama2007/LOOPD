from flask import Blueprint, jsonify, request

from models import db
from models.comment import Comment
from models.task import Task
from services.auth_service import error_response, get_current_user, get_membership
from services.notification_service import log_activity, notify

bp = Blueprint("comments", __name__, url_prefix="/api")


@bp.get("/tasks/<int:task_id>/comments")
def list_comments(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership:
        return error_response("You do not have access to this task.", 403)

    comments = Comment.query.filter_by(task_id=task_id).order_by(Comment.created_at.asc()).all()
    return jsonify({"success": True, "comments": [c.to_dict() for c in comments]})


@bp.post("/tasks/<int:task_id>/comments")
def create_comment(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership or membership.role == "viewer":
        return error_response("You do not have permission to comment.", 403)

    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content:
        return error_response("Comment cannot be empty.")
    if len(content) > 5000:
        return error_response("Comment is too long.")

    comment = Comment(task_id=task_id, user_id=user.id, content=content)
    db.session.add(comment)

    log_activity(task.organization_id, user.id, "comment_added", f"{user.name} commented on \"{task.title}\".", project_id=task.project_id, task_id=task.id)
    if task.assignee_id and task.assignee_id != user.id:
        notify(task.assignee_id, task.organization_id, "comment_added", f"New comment on {task.title}",
               f"{user.name}: {content[:80]}", related_id=task.id, related_type="task")
    if task.created_by != user.id and task.created_by != task.assignee_id:
        notify(task.created_by, task.organization_id, "comment_added", f"New comment on {task.title}",
               f"{user.name}: {content[:80]}", related_id=task.id, related_type="task")

    db.session.commit()
    return jsonify({"success": True, "message": "Comment added.", "comment": comment.to_dict()}), 201


@bp.put("/comments/<int:comment_id>")
def update_comment(comment_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    comment = db.session.get(Comment, comment_id)
    if not comment:
        return error_response("Comment not found.", 404)

    membership = get_membership(user.id, comment.task.organization_id)
    if not membership:
        return error_response("You do not have access to this comment.", 403)
    if comment.user_id != user.id and membership.role not in ("owner", "admin"):
        return error_response("You can only edit your own comments.", 403)

    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content:
        return error_response("Comment cannot be empty.")

    comment.content = content
    comment.edited = True
    db.session.commit()
    return jsonify({"success": True, "message": "Comment updated.", "comment": comment.to_dict()})


@bp.delete("/comments/<int:comment_id>")
def delete_comment(comment_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    comment = db.session.get(Comment, comment_id)
    if not comment:
        return error_response("Comment not found.", 404)

    membership = get_membership(user.id, comment.task.organization_id)
    if not membership:
        return error_response("You do not have access to this comment.", 403)
    if comment.user_id != user.id and membership.role not in ("owner", "admin"):
        return error_response("You can only delete your own comments.", 403)

    db.session.delete(comment)
    db.session.commit()
    return jsonify({"success": True, "message": "Comment deleted."})
