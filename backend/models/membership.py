from datetime import datetime, timezone

from . import db

ROLES = ("owner", "admin", "member", "viewer")


class Membership(db.Model):
    __tablename__ = "memberships"
    __table_args__ = (
        db.UniqueConstraint("user_id", "organization_id", name="uq_user_org"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    organization_id = db.Column(
        db.Integer, db.ForeignKey("organizations.id"), nullable=False, index=True
    )
    role = db.Column(db.String(20), nullable=False, default="member")
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    user = db.relationship("User", back_populates="memberships")
    organization = db.relationship("Organization", back_populates="memberships")

    def to_dict(self, include_user=True, include_org=False):
        data = {
            "id": self.id,
            "userId": self.user_id,
            "organizationId": self.organization_id,
            "role": self.role,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }
        if include_user and self.user:
            data["user"] = self.user.to_dict()
        if include_org and self.organization:
            data["organization"] = self.organization.to_dict()
        return data
