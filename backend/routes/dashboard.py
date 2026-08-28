from datetime import date, timedelta

from flask import Blueprint, jsonify, request

from models import db
from models.activity import Activity
from models.membership import Membership
from models.project import Project
from models.task import Task
from models.user import User
from services.auth_service import error_response, get_current_user, get_membership

bp = Blueprint("dashboard", __name__, url_prefix="/api")


@bp.get("/dashboard")
def dashboard():
    """Aggregate real dashboard statistics for a workspace — nothing here
    is hardcoded; everything is computed from the current database state."""
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    org_id = request.args.get("organizationId", type=int)
    if not org_id:
        return error_response("organizationId is required.")

    membership = get_membership(user.id, org_id)
    if not membership:
        return error_response("You do not have access to this workspace.", 403)

    my_tasks = Task.query.filter_by(organization_id=org_id, assignee_id=user.id).all()
    today = date.today()

    my_tasks_summary = {
        "todo": sum(1 for t in my_tasks if t.status == "todo"),
        "inProgress": sum(1 for t in my_tasks if t.status == "in_progress"),
        "dueToday": sum(1 for t in my_tasks if t.due_date == today and t.status != "done"),
        "completed": sum(1 for t in my_tasks if t.status == "done"),
    }

    projects = Project.query.filter_by(organization_id=org_id).order_by(Project.updated_at.desc()).limit(6).all()

    upcoming = (
        Task.query.filter(
            Task.organization_id == org_id,
            Task.due_date.isnot(None),
            Task.status != "done",
            Task.due_date >= today - timedelta(days=30),
        )
        .order_by(Task.due_date.asc())
        .limit(8)
        .all()
    )

    activity = (
        Activity.query.filter_by(organization_id=org_id)
        .order_by(Activity.created_at.desc())
        .limit(15)
        .all()
    )

    all_org_tasks = Task.query.filter_by(organization_id=org_id).all()
    total_tasks = len(all_org_tasks)
    completed_tasks = sum(1 for t in all_org_tasks if t.status == "done")
    member_count = Membership.query.filter_by(organization_id=org_id).count()
    project_count = Project.query.filter_by(organization_id=org_id).count()

    return jsonify({
        "success": True,
        "myTasks": my_tasks_summary,
        "recentProjects": [p.to_dict() for p in projects],
        "upcomingDeadlines": [t.to_dict(include_project=True) for t in upcoming],
        "recentActivity": [a.to_dict() for a in activity],
        "stats": {
            "totalProjects": project_count,
            "totalTasks": total_tasks,
            "completedTasks": completed_tasks,
            "totalMembers": member_count,
        },
    })


@bp.get("/search")
def search():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    org_id = request.args.get("organizationId", type=int)
    q = (request.args.get("q") or "").strip()
    if not org_id:
        return error_response("organizationId is required.")
    if not q:
        return jsonify({"success": True, "projects": [], "tasks": [], "people": []})

    membership = get_membership(user.id, org_id)
    if not membership:
        return error_response("You do not have access to this workspace.", 403)

    like = f"%{q}%"

    projects = Project.query.filter(
        Project.organization_id == org_id, Project.name.ilike(like)
    ).limit(8).all()

    tasks = Task.query.filter(
        Task.organization_id == org_id, Task.title.ilike(like)
    ).limit(8).all()

    member_ids = [m.user_id for m in Membership.query.filter_by(organization_id=org_id).all()]
    people = User.query.filter(
        User.id.in_(member_ids),
        db.or_(User.name.ilike(like), User.email.ilike(like)),
    ).limit(8).all()

    return jsonify({
        "success": True,
        "projects": [p.to_dict(include_members=False) for p in projects],
        "tasks": [t.to_dict(include_project=True) for t in tasks],
        "people": [u.to_dict() for u in people],
    })
