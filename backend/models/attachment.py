from datetime import datetime, timezone

from . import db


class Attachment(db.Model):
    __tablename__ = "attachments"

    id = db.Column(db.Integer, primary_key=True)
    organization_id = db.Column(
        db.Integer, db.ForeignKey("organizations.id"), nullable=False, index=True
    )
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=True, index=True)
    task_id = db.Column(db.Integer, db.ForeignKey("tasks.id"), nullable=True, index=True)
    uploaded_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    original_name = db.Column(db.String(255), nullable=False)
    stored_name = db.Column(db.String(255), nullable=False, unique=True)
    file_path = db.Column(db.String(500), nullable=False)
    file_size = db.Column(db.Integer, nullable=False)
    mime_type = db.Column(db.String(120), nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    task = db.relationship("Task", back_populates="attachments")
    uploader = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "organizationId": self.organization_id,
            "projectId": self.project_id,
            "taskId": self.task_id,
            "uploadedBy": self.uploaded_by,
            "uploader": self.uploader.to_dict() if self.uploader else None,
            "originalName": self.original_name,
            "fileSize": self.file_size,
            "mimeType": self.mime_type,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "downloadUrl": f"/api/files/{self.id}/download",
        }
