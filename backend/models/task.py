from datetime import datetime, timezone, date

from . import db

TASK_STATUSES = ("todo", "in_progress", "review", "done")
TASK_PRIORITIES = ("low", "medium", "high", "urgent")


class Task(db.Model):
    __tablename__ = "tasks"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False, index=True)
    organization_id = db.Column(
        db.Integer, db.ForeignKey("organizations.id"), nullable=False, index=True
    )
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, default="")
    status = db.Column(db.String(20), nullable=False, default="todo")
    priority = db.Column(db.String(20), nullable=False, default="medium")
    assignee_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    due_date = db.Column(db.Date, nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(
        db.DateTime, default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    project = db.relationship("Project", back_populates="tasks")
    assignee = db.relationship("User", foreign_keys=[assignee_id])
    creator = db.relationship("User", foreign_keys=[created_by])
    comments = db.relationship("Comment", back_populates="task", cascade="all, delete-orphan")
    attachments = db.relationship("Attachment", back_populates="task", cascade="all, delete-orphan")

    def deadline_state(self):
        if self.status == "done":
            return "completed"
        if not self.due_date:
            return "none"
        today = date.today()
        delta = (self.due_date - today).days
        if delta < 0:
            return "overdue"
        if delta == 0:
            return "due_today"
        if delta <= 2:
            return "due_soon"
        return "upcoming"

    def to_dict(self, include_project=False):
        data = {
            "id": self.id,
            "projectId": self.project_id,
            "organizationId": self.organization_id,
            "title": self.title,
            "description": self.description,
            "status": self.status,
            "priority": self.priority,
            "assigneeId": self.assignee_id,
            "assignee": self.assignee.to_dict() if self.assignee else None,
            "createdBy": self.created_by,
            "creator": self.creator.to_dict() if self.creator else None,
            "dueDate": self.due_date.isoformat() if self.due_date else None,
            "deadlineState": self.deadline_state(),
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
            "commentCount": len(self.comments),
            "attachmentCount": len(self.attachments),
        }
        if include_project and self.project:
            data["projectName"] = self.project.name
        return data
