"""
Notification + activity-feed helpers.

Every meaningful event in LOOPD (task assigned, comment added, file
uploaded, member invited, etc.) should call `notify()` and/or
`log_activity()` so the dashboard and notification bell reflect real
database state rather than hardcoded numbers.
"""
from models import db
from models.activity import Activity
from models.notification import Notification


def notify(user_id, organization_id, type_, title, message="", related_id=None, related_type=None):
    if not user_id:
        return None
    n = Notification(
        user_id=user_id,
        organization_id=organization_id,
        type=type_,
        title=title,
        message=message,
        related_id=related_id,
        related_type=related_type,
    )
    db.session.add(n)
    return n


def notify_many(user_ids, organization_id, type_, title, message="", related_id=None, related_type=None, exclude_user_id=None):
    created = []
    for uid in set(user_ids):
        if exclude_user_id and uid == exclude_user_id:
            continue
        created.append(
            notify(uid, organization_id, type_, title, message, related_id, related_type)
        )
    return created


def log_activity(organization_id, user_id, type_, message, project_id=None, task_id=None):
    a = Activity(
        organization_id=organization_id,
        project_id=project_id,
        task_id=task_id,
        user_id=user_id,
        type=type_,
        message=message,
    )
    db.session.add(a)
    return a
