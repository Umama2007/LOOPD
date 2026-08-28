from datetime import datetime, timezone

from . import db


class Organization(db.Model):
    __tablename__ = "organizations"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text, default="")
    owner_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    memberships = db.relationship(
        "Membership", back_populates="organization", cascade="all, delete-orphan"
    )
    projects = db.relationship(
        "Project", back_populates="organization", cascade="all, delete-orphan"
    )
    invitations = db.relationship(
        "Invitation", back_populates="organization", cascade="all, delete-orphan"
    )

    def to_dict(self, member_count=None):
        data = {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "ownerId": self.owner_id,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }
        if member_count is not None:
            data["memberCount"] = member_count
        return data
