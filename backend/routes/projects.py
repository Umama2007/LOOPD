from datetime import datetime

from flask import Blueprint, jsonify, request

from models import db
from models.membership import Membership
from models.project import PROJECT_PRIORITIES, PROJECT_STATUSES, Project, ProjectMember
from models.user import User
from services.auth_service import error_response, get_current_user, get_membership
from services.notification_service import log_activity, notify_many

bp = Blueprint("projects", __name__, url_prefix="/api/projects")


def parse_date(value):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


@bp.get("")
def list_projects():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    org_id = request.args.get("organizationId", type=int)
    if not org_id:
        return error_response("organizationId is required.")

    membership = get_membership(user.id, org_id)
    if not membership:
        return error_response("You do not have access to this workspace.", 403)

    query = Project.query.filter_by(organization_id=org_id)

    status = request.args.get("status")
    if status and status != "all":
        query = query.filter_by(status=status)
    priority = request.args.get("priority")
    if priority and priority != "all":
        query = query.filter_by(priority=priority)
    search = request.args.get("q")
    if search:
        query = query.filter(Project.name.ilike(f"%{search}%"))

    sort = request.args.get("sort", "created_desc")
    if sort == "due_date":
        query = query.order_by(Project.due_date.asc().nullslast())
    elif sort == "priority":
        query = query.order_by(Project.priority.desc())
    elif sort == "name":
        query = query.order_by(Project.name.asc())
    else:
        query = query.order_by(Project.created_at.desc())

    projects = query.all()
    return jsonify({"success": True, "projects": [p.to_dict() for p in projects]})


@bp.post("")
def create_project():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    data = request.get_json(silent=True) or {}
    org_id = data.get("organizationId")
    if not org_id:
        return error_response("organizationId is required.")

    membership = get_membership(user.id, org_id)
    if not membership:
        return error_response("You do not have access to this workspace.", 403)
    if membership.role not in ("owner", "admin"):
        return error_response("You do not have permission to create projects.", 403)

    name = (data.get("name") or "").strip()
    if not name:
        return error_response("Project name is required.")

    status = data.get("status") or "planning"
    priority = data.get("priority") or "medium"
    if status not in PROJECT_STATUSES:
        return error_response("Invalid project status.")
    if priority not in PROJECT_PRIORITIES:
        return error_response("Invalid project priority.")

    project = Project(
        organization_id=org_id,
        name=name,
        description=(data.get("description") or "").strip(),
        status=status,
        priority=priority,
        start_date=parse_date(data.get("startDate")),
        due_date=parse_date(data.get("dueDate")),
        created_by=user.id,
    )
    db.session.add(project)
    db.session.flush()

    member_ids = set(data.get("memberIds") or [])
    member_ids.add(user.id)
    for uid in member_ids:
        if get_membership(uid, org_id):
            db.session.add(ProjectMember(project_id=project.id, user_id=uid))

    log_activity(org_id, user.id, "project_created", f"{user.name} created project \"{project.name}\".", project_id=project.id)
    notify_many(
        member_ids, org_id, "project_updated", f"Added to project {project.name}",
        f"{user.name} added you to \"{project.name}\".", related_id=project.id,
        related_type="project", exclude_user_id=user.id,
    )
    db.session.commit()

    return jsonify({"success": True, "message": "Project created successfully.", "project": project.to_dict()}), 201


@bp.get("/<int:project_id>")
def get_project(project_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    project = db.session.get(Project, project_id)
    if not project:
        return error_response("Project not found.", 404)

    membership = get_membership(user.id, project.organization_id)
    if not membership:
        return error_response("You do not have access to this project.", 403)

    return jsonify({"success": True, "project": project.to_dict()})


@bp.put("/<int:project_id>")
def update_project(project_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    project = db.session.get(Project, project_id)
    if not project:
        return error_response("Project not found.", 404)

    membership = get_membership(user.id, project.organization_id)
    if not membership or membership.role not in ("owner", "admin"):
        return error_response("You do not have permission to edit this project.", 403)

    data = request.get_json(silent=True) or {}
    if "name" in data:
        name = (data.get("name") or "").strip()
        if not name:
            return error_response("Project name cannot be empty.")
        project.name = name
    if "description" in data:
        project.description = (data.get("description") or "").strip()
    if "status" in data:
        if data["status"] not in PROJECT_STATUSES:
            return error_response("Invalid project status.")
        project.status = data["status"]
    if "priority" in data:
        if data["priority"] not in PROJECT_PRIORITIES:
            return error_response("Invalid project priority.")
        project.priority = data["priority"]
    if "startDate" in data:
        project.start_date = parse_date(data.get("startDate"))
    if "dueDate" in data:
        project.due_date = parse_date(data.get("dueDate"))
    if "memberIds" in data:
        ProjectMember.query.filter_by(project_id=project.id).delete()
        for uid in set(data.get("memberIds") or []):
            if get_membership(uid, project.organization_id):
                db.session.add(ProjectMember(project_id=project.id, user_id=uid))

    log_activity(project.organization_id, user.id, "project_updated", f"{user.name} updated project \"{project.name}\".", project_id=project.id)
    db.session.commit()

    return jsonify({"success": True, "message": "Project updated.", "project": project.to_dict()})


@bp.delete("/<int:project_id>")
def delete_project(project_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    project = db.session.get(Project, project_id)
    if not project:
        return error_response("Project not found.", 404)

    membership = get_membership(user.id, project.organization_id)
    if not membership or membership.role not in ("owner", "admin"):
        return error_response("You do not have permission to delete this project.", 403)

    org_id = project.organization_id
    name = project.name
    db.session.delete(project)
    log_activity(org_id, user.id, "project_deleted", f"{user.name} deleted project \"{name}\".")
    db.session.commit()

    return jsonify({"success": True, "message": "Project deleted."})


@bp.get("/<int:project_id>/tasks")
def project_tasks(project_id):
    from models.task import Task

    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    project = db.session.get(Project, project_id)
    if not project:
        return error_response("Project not found.", 404)

    membership = get_membership(user.id, project.organization_id)
    if not membership:
        return error_response("You do not have access to this project.", 403)

    tasks = Task.query.filter_by(project_id=project_id).order_by(Task.created_at.desc()).all()
    return jsonify({"success": True, "tasks": [t.to_dict() for t in tasks]})
