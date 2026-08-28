from datetime import datetime

from flask import Blueprint, jsonify, request

from models import db
from models.project import Project
from models.task import TASK_PRIORITIES, TASK_STATUSES, Task
from services.auth_service import error_response, get_current_user, get_membership
from services.notification_service import log_activity, notify

bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")


def parse_date(value):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


@bp.get("")
def list_tasks():
    """List tasks. Supports either organizationId (all tasks in workspace,
    e.g. for 'My Tasks') or projectId, plus filters."""
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    org_id = request.args.get("organizationId", type=int)
    project_id = request.args.get("projectId", type=int)

    if project_id:
        project = db.session.get(Project, project_id)
        if not project:
            return error_response("Project not found.", 404)
        org_id = project.organization_id

    if not org_id:
        return error_response("organizationId or projectId is required.")

    membership = get_membership(user.id, org_id)
    if not membership:
        return error_response("You do not have access to this workspace.", 403)

    query = Task.query.filter_by(organization_id=org_id)
    if project_id:
        query = query.filter_by(project_id=project_id)

    status = request.args.get("status")
    if status and status != "all":
        query = query.filter_by(status=status)
    priority = request.args.get("priority")
    if priority and priority != "all":
        query = query.filter_by(priority=priority)
    assignee_id = request.args.get("assigneeId", type=int)
    if assignee_id:
        query = query.filter_by(assignee_id=assignee_id)
    if request.args.get("mine") == "true":
        query = query.filter_by(assignee_id=user.id)
    search = request.args.get("q")
    if search:
        query = query.filter(Task.title.ilike(f"%{search}%"))

    sort = request.args.get("sort", "created_desc")
    if sort == "due_date":
        query = query.order_by(Task.due_date.asc().nullslast())
    elif sort == "priority":
        order = {"urgent": 0, "high": 1, "medium": 2, "low": 3}
        tasks = query.all()
        tasks.sort(key=lambda t: order.get(t.priority, 4))
        return jsonify({"success": True, "tasks": [t.to_dict(include_project=True) for t in tasks]})
    else:
        query = query.order_by(Task.created_at.desc())

    tasks = query.all()
    return jsonify({"success": True, "tasks": [t.to_dict(include_project=True) for t in tasks]})


@bp.post("")
def create_task():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    data = request.get_json(silent=True) or {}
    project_id = data.get("projectId")
    if not project_id:
        return error_response("projectId is required.")

    project = db.session.get(Project, project_id)
    if not project:
        return error_response("Project not found.", 404)

    membership = get_membership(user.id, project.organization_id)
    if not membership or membership.role == "viewer":
        return error_response("You do not have permission to create tasks.", 403)

    title = (data.get("title") or "").strip()
    if not title:
        return error_response("Task title is required.")

    status = data.get("status") or "todo"
    priority = data.get("priority") or "medium"
    if status not in TASK_STATUSES:
        return error_response("Invalid task status.")
    if priority not in TASK_PRIORITIES:
        return error_response("Invalid task priority.")

    assignee_id = data.get("assigneeId")
    if assignee_id and not get_membership(assignee_id, project.organization_id):
        return error_response("Assignee must be a member of this workspace.")

    task = Task(
        project_id=project_id,
        organization_id=project.organization_id,
        title=title,
        description=(data.get("description") or "").strip(),
        status=status,
        priority=priority,
        assignee_id=assignee_id,
        created_by=user.id,
        due_date=parse_date(data.get("dueDate")),
    )
    db.session.add(task)
    db.session.flush()

    log_activity(project.organization_id, user.id, "task_created", f"{user.name} created task \"{task.title}\".", project_id=project.id, task_id=task.id)
    if assignee_id and assignee_id != user.id:
        notify(assignee_id, project.organization_id, "task_assigned", f"You were assigned: {task.title}",
               f"{user.name} assigned you a task in {project.name}.", related_id=task.id, related_type="task")

    db.session.commit()
    return jsonify({"success": True, "message": "Task created successfully.", "task": task.to_dict()}), 201


@bp.get("/<int:task_id>")
def get_task(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership:
        return error_response("You do not have access to this task.", 403)

    return jsonify({"success": True, "task": task.to_dict(include_project=True)})


@bp.put("/<int:task_id>")
def update_task(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership:
        return error_response("You do not have access to this task.", 403)
    if membership.role == "viewer":
        return error_response("You do not have permission to edit tasks.", 403)
    is_assignee_only_change = membership.role == "member"

    data = request.get_json(silent=True) or {}
    changes = []

    if "title" in data and membership.role in ("owner", "admin"):
        title = (data.get("title") or "").strip()
        if not title:
            return error_response("Task title cannot be empty.")
        task.title = title
    if "description" in data and membership.role in ("owner", "admin"):
        task.description = (data.get("description") or "").strip()

    if "status" in data:
        if data["status"] not in TASK_STATUSES:
            return error_response("Invalid task status.")
        if task.status != data["status"]:
            old_status = task.status
            task.status = data["status"]
            changes.append(f"changed status from {old_status.replace('_',' ')} to {task.status.replace('_',' ')}")

    if "priority" in data and membership.role in ("owner", "admin"):
        if data["priority"] not in TASK_PRIORITIES:
            return error_response("Invalid task priority.")
        task.priority = data["priority"]
        changes.append(f"set priority to {task.priority}")

    if "dueDate" in data and membership.role in ("owner", "admin"):
        task.due_date = parse_date(data.get("dueDate"))
        changes.append("updated the due date")

    if "assigneeId" in data and membership.role in ("owner", "admin"):
        new_assignee = data.get("assigneeId")
        if new_assignee and not get_membership(new_assignee, task.organization_id):
            return error_response("Assignee must be a member of this workspace.")
        if new_assignee != task.assignee_id:
            task.assignee_id = new_assignee
            if new_assignee:
                notify(new_assignee, task.organization_id, "task_assigned", f"You were assigned: {task.title}",
                       f"{user.name} assigned you this task.", related_id=task.id, related_type="task")
            changes.append("changed the assignee")

    if changes:
        log_activity(task.organization_id, user.id, "task_updated", f"{user.name} {', '.join(changes)} on \"{task.title}\".", project_id=task.project_id, task_id=task.id)
        if task.assignee_id and task.assignee_id != user.id:
            notify(task.assignee_id, task.organization_id, "task_status_changed", f"Task updated: {task.title}",
                   f"{user.name} {', '.join(changes)}.", related_id=task.id, related_type="task")

    db.session.commit()
    return jsonify({"success": True, "message": "Task updated.", "task": task.to_dict(include_project=True)})


@bp.delete("/<int:task_id>")
def delete_task(task_id):
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    task = db.session.get(Task, task_id)
    if not task:
        return error_response("Task not found.", 404)

    membership = get_membership(user.id, task.organization_id)
    if not membership or membership.role not in ("owner", "admin"):
        return error_response("You do not have permission to delete this task.", 403)

    org_id = task.organization_id
    title = task.title
    project_id = task.project_id
    db.session.delete(task)
    log_activity(org_id, user.id, "task_deleted", f"{user.name} deleted task \"{title}\".", project_id=project_id)
    db.session.commit()

    return jsonify({"success": True, "message": "Task deleted."})
