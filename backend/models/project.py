from datetime import datetime, timezone

from . import db

PROJECT_STATUSES = ("planning", "active", "on_hold", "completed")
PROJECT_PRIORITIES = ("low", "medium", "high", "urgent")


class Project(db.Model):
    __tablename__ = "projects"

    id = db.Column(db.Integer, primary_key=True)
    organization_id = db.Column(
        db.Integer, db.ForeignKey("organizations.id"), nullable=False, index=True
    )
    name = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text, default="")
    status = db.Column(db.String(20), nullable=False, default="planning")
    priority = db.Column(db.String(20), nullable=False, default="medium")
    start_date = db.Column(db.Date, nullable=True)
    due_date = db.Column(db.Date, nullable=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(
        db.DateTime, default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    organization = db.relationship("Organization", back_populates="projects")
    tasks = db.relationship("Task", back_populates="project", cascade="all, delete-orphan")
    members = db.relationship(
        "ProjectMember", back_populates="project", cascade="all, delete-orphan"
    )

    def progress(self):
        total = len(self.tasks)
        if total == 0:
            return 0
        done = sum(1 for t in self.tasks if t.status == "done")
        return round((done / total) * 100)

    def to_dict(self, include_members=True):
        data = {
            "id": self.id,
            "organizationId": self.organization_id,
            "name": self.name,
            "description": self.description,
            "status": self.status,
            "priority": self.priority,
            "startDate": self.start_date.isoformat() if self.start_date else None,
            "dueDate": self.due_date.isoformat() if self.due_date else None,
            "createdBy": self.created_by,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
            "taskCount": len(self.tasks),
            "completedTaskCount": sum(1 for t in self.tasks if t.status == "done"),
            "progress": self.progress(),
        }
        if include_members:
            data["members"] = [
                pm.user.to_dict() for pm in self.members if pm.user
            ]
        return data


class ProjectMember(db.Model):
    __tablename__ = "project_members"
    __table_args__ = (
        db.UniqueConstraint("project_id", "user_id", name="uq_project_user"),
    )

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    added_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    project = db.relationship("Project", back_populates="members")
    user = db.relationship("User")
