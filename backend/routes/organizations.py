from datetime import datetime, timezone

from flask import Blueprint, jsonify, request

from models import db
from models.invitation import Invitation, generate_token
from models.membership import Membership
from models.organization import Organization
from models.user import User
from services.auth_service import (
    ROLE_RANK,
    error_response,
    get_current_user,
    get_membership,
    is_valid_email,
    membership_required,
)
from services.notification_service import log_activity, notify

bp = Blueprint("organizations", __name__, url_prefix="/api/organizations")


@bp.get("")
def list_organizations():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    memberships = Membership.query.filter_by(user_id=user.id).all()
    orgs = []
    for m in memberships:
        org = m.organization
        member_count = Membership.query.filter_by(organization_id=org.id).count()
        data = org.to_dict(member_count=member_count)
        data["myRole"] = m.role
        orgs.append(data)
    return jsonify({"success": True, "organizations": orgs})


@bp.post("")
def create_organization():
    user = get_current_user()
    if not user:
        return error_response("Authentication required.", 401)

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()

    if not name:
        return error_response("Workspace name is required.")
    if len(name) > 150:
        return error_response("Workspace name is too long.")

    org = Organization(name=name, description=description, owner_id=user.id)
    db.session.add(org)
    db.session.flush()

    membership = Membership(user_id=user.id, organization_id=org.id, role="owner")
    db.session.add(membership)
    log_activity(org.id, user.id, "workspace_created", f"{user.name} created the workspace \"{org.name}\".")
    db.session.commit()

    data = org.to_dict(member_count=1)
    data["myRole"] = "owner"
    return jsonify({"success": True, "message": "Workspace created successfully.", "organization": data}), 201


@bp.get("/<int:org_id>")
@membership_required("viewer")
def get_organization(user, membership, org_id):
    org = db.session.get(Organization, org_id)
    if not org:
        return error_response("Workspace not found.", 404)
    member_count = Membership.query.filter_by(organization_id=org.id).count()
    data = org.to_dict(member_count=member_count)
    data["myRole"] = membership.role
    return jsonify({"success": True, "organization": data})


@bp.put("/<int:org_id>")
@membership_required("admin")
def update_organization(user, membership, org_id):
    org = db.session.get(Organization, org_id)
    if not org:
        return error_response("Workspace not found.", 404)

    data = request.get_json(silent=True) or {}
    if "name" in data:
        name = (data.get("name") or "").strip()
        if not name:
            return error_response("Workspace name cannot be empty.")
        org.name = name
    if "description" in data:
        org.description = (data.get("description") or "").strip()

    db.session.commit()
    return jsonify({"success": True, "message": "Workspace updated.", "organization": org.to_dict()})


@bp.delete("/<int:org_id>")
@membership_required("owner")
def delete_organization(user, membership, org_id):
    org = db.session.get(Organization, org_id)
    if not org:
        return error_response("Workspace not found.", 404)

    db.session.delete(org)
    db.session.commit()
    return jsonify({"success": True, "message": "Workspace deleted."})


@bp.get("/<int:org_id>/members")
@membership_required("viewer")
def list_members(user, membership, org_id):
    members = Membership.query.filter_by(organization_id=org_id).all()
    return jsonify({"success": True, "members": [m.to_dict() for m in members]})


@bp.put("/<int:org_id>/members/<int:member_id>")
@membership_required("admin")
def update_member(user, membership, org_id, member_id):
    target = db.session.get(Membership, member_id)
    if not target or target.organization_id != org_id:
        return error_response("Member not found.", 404)

    data = request.get_json(silent=True) or {}
    new_role = data.get("role")
    if new_role not in ("owner", "admin", "member", "viewer"):
        return error_response("Invalid role.")

    if target.role == "owner" and new_role != "owner":
        return error_response("Ownership must be transferred via workspace transfer, not a role edit.", 403)
    if new_role == "owner" and membership.role != "owner":
        return error_response("Only the current owner can transfer ownership.", 403)
    if new_role == "owner":
        org = db.session.get(Organization, org_id)
        current_owner_membership = get_membership(org.owner_id, org_id)
        if current_owner_membership:
            current_owner_membership.role = "admin"
        org.owner_id = target.user_id

    target.role = new_role
    db.session.commit()
    return jsonify({"success": True, "message": "Member role updated.", "member": target.to_dict()})


@bp.delete("/<int:org_id>/members/<int:member_id>")
@membership_required("admin")
def remove_member(user, membership, org_id, member_id):
    target = db.session.get(Membership, member_id)
    if not target or target.organization_id != org_id:
        return error_response("Member not found.", 404)
    if target.role == "owner":
        return error_response("The workspace owner cannot be removed.", 403)
    if ROLE_RANK.get(membership.role, 0) < ROLE_RANK.get(target.role, 0) and membership.role != "owner":
        return error_response("You cannot remove a member with an equal or higher role.", 403)

    db.session.delete(target)
    db.session.commit()
    return jsonify({"success": True, "message": "Member removed from workspace."})


@bp.get("/<int:org_id>/invitations")
@membership_required("admin")
def list_invitations(user, membership, org_id):
    invites = Invitation.query.filter_by(organization_id=org_id).order_by(Invitation.created_at.desc()).all()
    return jsonify({"success": True, "invitations": [i.to_dict() for i in invites]})


@bp.post("/<int:org_id>/invite")
@membership_required("admin")
def invite_member(user, membership, org_id):
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    role = data.get("role") or "member"

    if not is_valid_email(email):
        return error_response("Please enter a valid email address.")
    if role not in ("admin", "member", "viewer"):
        return error_response("Invalid role for invitation.")
    if role == "admin" and membership.role != "owner":
        return error_response("Only the workspace owner can invite admins.", 403)

    existing_user = User.query.filter_by(email=email).first()
    if existing_user:
        already_member = get_membership(existing_user.id, org_id)
        if already_member:
            return error_response("This person is already a member of the workspace.", 409)

    existing_invite = Invitation.query.filter_by(
        organization_id=org_id, email=email, status="pending"
    ).first()
    if existing_invite and not existing_invite.is_expired():
        return error_response("An active invitation already exists for this email.", 409)

    invite = Invitation(
        organization_id=org_id,
        email=email,
        role=role,
        invited_by=user.id,
        token=generate_token(),
    )
    db.session.add(invite)

    org = db.session.get(Organization, org_id)
    if existing_user:
        notify(
            existing_user.id, org_id, "invitation",
            f"You've been invited to {org.name}",
            f"{user.name} invited you to join as {role}.",
            related_id=invite.id, related_type="invitation",
        )
    log_activity(org_id, user.id, "member_invited", f"{user.name} invited {email} as {role}.")
    db.session.commit()

    return jsonify({"success": True, "message": "Invitation sent.", "invitation": invite.to_dict()}), 201


@bp.delete("/<int:org_id>/invitations/<int:invite_id>")
@membership_required("admin")
def revoke_invitation(user, membership, org_id, invite_id):
    invite = db.session.get(Invitation, invite_id)
    if not invite or invite.organization_id != org_id:
        return error_response("Invitation not found.", 404)
    invite.status = "revoked"
    db.session.commit()
    return jsonify({"success": True, "message": "Invitation revoked."})


@bp.get("/invitations/<token>")
def get_invitation(token):
    invite = Invitation.query.filter_by(token=token).first()
    if not invite:
        return error_response("Invitation not found.", 404)
    return jsonify({"success": True, "invitation": invite.to_dict()})


@bp.post("/invitations/<token>/accept")
def accept_invitation(token):
    user = get_current_user()
    if not user:
        return error_response("You must be logged in to accept an invitation.", 401)

    invite = Invitation.query.filter_by(token=token).first()
    if not invite:
        return error_response("Invitation not found.", 404)
    if invite.status != "pending":
        return error_response(f"This invitation is {invite.status}.", 409)
    if invite.is_expired():
        invite.status = "expired"
        db.session.commit()
        return error_response("This invitation has expired.", 409)
    if invite.email != user.email:
        return error_response("This invitation was sent to a different email address.", 403)

    existing = get_membership(user.id, invite.organization_id)
    if existing:
        invite.status = "accepted"
        db.session.commit()
        return error_response("You are already a member of this workspace.", 409)

    membership = Membership(user_id=user.id, organization_id=invite.organization_id, role=invite.role)
    db.session.add(membership)
    invite.status = "accepted"

    org = db.session.get(Organization, invite.organization_id)
    log_activity(org.id, user.id, "member_joined", f"{user.name} joined the workspace.")
    if org.owner_id != user.id:
        notify(org.owner_id, org.id, "member_joined", "New member joined", f"{user.name} joined {org.name}.")
    db.session.commit()

    data = org.to_dict()
    data["myRole"] = membership.role
    return jsonify({"success": True, "message": f"You've joined {org.name}!", "organization": data})
