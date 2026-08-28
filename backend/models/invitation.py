import secrets
from datetime import datetime, timedelta, timezone

from . import db


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def default_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=7)


class Invitation(db.Model):
    __tablename__ = "invitations"

    id = db.Column(db.Integer, primary_key=True)
    organization_id = db.Column(
        db.Integer, db.ForeignKey("organizations.id"), nullable=False, index=True
    )
    email = db.Column(db.String(255), nullable=False, index=True)
    role = db.Column(db.String(20), nullable=False, default="member")
    token = db.Column(db.String(64), nullable=False, unique=True, default=generate_token)
    invited_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    status = db.Column(db.String(20), nullable=False, default="pending")  # pending/accepted/revoked/expired
    expires_at = db.Column(db.DateTime, default=default_expiry)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    organization = db.relationship("Organization", back_populates="invitations")

    def is_expired(self) -> bool:
        expires = self.expires_at
        if expires and expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        return expires is not None and expires < datetime.now(timezone.utc)

    def to_dict(self):
        return {
            "id": self.id,
            "organizationId": self.organization_id,
            "organizationName": self.organization.name if self.organization else None,
            "email": self.email,
            "role": self.role,
            "token": self.token,
            "status": "expired" if (self.status == "pending" and self.is_expired()) else self.status,
            "expiresAt": self.expires_at.isoformat() if self.expires_at else None,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }
