import os

from flask import Blueprint, jsonify, request, send_from_directory

from config import Config
from models import db
from models.attachment import Attachment
from models.task import Task
from services.auth_service import error_response, get_current_user, get_membership
from services.file_service import delete_upload, save_upload
from services.notification_service import log_activity, notify

bp = Blueprint("files", __name__, url_prefix="/api")


@bp.post("/tasks/<int:task_id>/attachments")
def upload_attachment(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership or membership.role == "viewer":
        return error_response("You do not have permission to upload files.", 403)

    if "file" not in request.files:
        return error_response("No file provided.")
    file = request.files["file"]
    if not file or file.filename == "":
        return error_response("No file selected.")

    try:
        original_name, stored_name, relative_path, size, mime_type = save_upload(
            file, task.organization_id
        )
    except ValueError as e:
        return error_response(str(e), 422)

    attachment = Attachment(
        organization_id=task.organization_id,
        project_id=task.project_id,
        task_id=task.id,
        uploaded_by=user.id,
        original_name=original_name,
        stored_name=stored_name,
        file_path=relative_path,
        file_size=size,
        mime_type=mime_type,
    )
    db.session.add(attachment)

    log_activity(task.organization_id, user.id, "file_uploaded", f"{user.name} uploaded \"{original_name}\" to \"{task.title}\".", project_id=task.project_id, task_id=task.id)
    if task.assignee_id and task.assignee_id != user.id:
        notify(task.assignee_id, task.organization_id, "file_uploaded", f"File added to {task.title}",
               f"{user.name} uploaded {original_name}.", related_id=task.id, related_type="task")

    db.session.commit()
    return jsonify({"success": True, "message": "File uploaded.", "attachment": attachment.to_dict()}), 201


@bp.get("/tasks/<int:task_id>/attachments")
def list_attachments(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership:
        return error_response("You do not have access to this task.", 403)

    attachments = Attachment.query.filter_by(task_id=task_id).order_by(Attachment.created_at.desc()).all()
    return jsonify({"success": True, "attachments": [a.to_dict() for a in attachments]})


@bp.get("/files/<int:attachment_id>/download")
def download_attachment(attachment_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    attachment = db.session.get(Attachment, attachment_id)
    if not attachment:
        return error_response("File not found.", 404)

    membership = get_membership(user.id, attachment.organization_id)
    if not membership:
        return error_response("You do not have access to this file.", 403)

    directory = os.path.join(Config.UPLOAD_FOLDER, str(attachment.organization_id))
    return send_from_directory(directory, attachment.stored_name, as_attachment=True,
                                download_name=attachment.original_name)


@bp.delete("/files/<int:attachment_id>")
def delete_attachment(attachment_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    attachment = db.session.get(Attachment, attachment_id)
    if not attachment:
        return error_response("File not found.", 404)

    membership = get_membership(user.id, attachment.organization_id)
    if not membership:
        return error_response("You do not have access to this file.", 403)
    if attachment.uploaded_by != user.id and membership.role not in ("owner", "admin"):
        return error_response("You do not have permission to delete this file.", 403)

    delete_upload(attachment.file_path)
    db.session.delete(attachment)
    db.session.commit()
    return jsonify({"success": True, "message": "File deleted."})
