from datetime import datetime, timezone

from . import db


class Activity(db.Model):
    """Lightweight audit/activity trail used for dashboard + task history."""

    __tablename__ = "activities"

    id = db.Column(db.Integer, primary_key=True)
    organization_id = db.Column(
        db.Integer, db.ForeignKey("organizations.id"), nullable=False, index=True
    )
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=True, index=True)
    task_id = db.Column(db.Integer, db.ForeignKey("tasks.id"), nullable=True, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    type = db.Column(db.String(50), nullable=False)
    message = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    user = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "organizationId": self.organization_id,
            "projectId": self.project_id,
            "taskId": self.task_id,
            "userId": self.user_id,
            "user": self.user.to_dict() if self.user else None,
            "type": self.type,
            "message": self.message,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }
