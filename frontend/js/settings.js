(function () {
/**
 * Settings page: workspace name/description, member list with role
 * management + removal, pending invitations, and workspace deletion.
 * All actions are additionally gated server-side; the UI only hides
 * what a role cannot do to avoid a confusing dead-end click.
 */
const { escapeHtml, initialsAvatar, roleBadge, timeAgo, showToast, showError, setButtonLoading, confirmDialog, qs, qsa } = window.LoopdCommon;

const LoopdSettings = {
  org: null,
  members: [],
  invitations: [],

  async init() {
    const shellData = await LoopdShell.init("settings");
    if (!shellData) return;

    const pageBody = qs("#page-body");

    if (!LoopdShell.activeOrgId) {
      pageBody.innerHTML = `<div class="page-content"><div class="state-block card"><h3>No workspace yet</h3><p>Create a workspace to manage its settings.</p></div></div>`;
      return;
    }

    pageBody.innerHTML = `<div class="page-content"><div class="state-block" id="set-loading"><span class="spinner spinner-lg"></span></div><div id="set-root" class="hidden"></div></div>`;

    try {
      const [orgRes, membersRes] = await Promise.all([
        Api.get(`/organizations/${LoopdShell.activeOrgId}`),
        Api.get(`/organizations/${LoopdShell.activeOrgId}/members`),
      ]);
      this.org = orgRes.organization;
      this.members = membersRes.members || [];
      if (this.canManage()) {
        try {
          const invRes = await Api.get(`/organizations/${LoopdShell.activeOrgId}/invitations`);
          this.invitations = (invRes.invitations || []).filter((i) => i.status === "pending");
        } catch (e) { this.invitations = []; }
      }
      this.render();
    } catch (err) {
      qs("#set-loading").innerHTML = `<p class="text-muted">${escapeHtml(err.message)}</p>`;
    }
  },

  canManage() { return ["owner", "admin"].includes(this.org?.myRole); },
  isOwner() { return this.org?.myRole === "owner"; },

  render() {
    qs("#set-loading").classList.add("hidden");
    const root = qs("#set-root");
    root.classList.remove("hidden");
    const org = this.org;

    root.innerHTML = `
      <div class="page-header"><div><h1>Workspace Settings</h1><p class="text-muted">${escapeHtml(org.name)}</p></div></div>

      <div class="settings-section">
        <h2>General</h2>
        <p class="section-desc">Basic information about your workspace.</p>
        <div class="card card-padded">
          <div class="field mb-3">
            <label class="field-label" for="ws-name">Workspace name</label>
            <input class="input" id="ws-name" value="${escapeHtml(org.name)}" ${this.canManage() ? "" : "disabled"} maxlength="150">
          </div>
          <div class="field mb-3">
            <label class="field-label" for="ws-desc">Description</label>
            <textarea class="input" id="ws-desc" ${this.canManage() ? "" : "disabled"}>${escapeHtml(org.description || "")}</textarea>
          </div>
          ${this.canManage() ? `<button class="btn btn-primary" id="ws-save-btn">Save Changes</button>` : `<p class="text-caption">Only owners and admins can edit workspace settings.</p>`}
        </div>
      </div>

      <div class="settings-section" id="members">
        <h2>Members</h2>
        <p class="section-desc">${this.members.length} member${this.members.length === 1 ? "" : "s"} in this workspace.</p>
        <div class="card">
          ${this.members.map((m) => this.memberRowHtml(m)).join("")}
        </div>
      </div>

      ${this.canManage() ? `
        <div class="settings-section">
          <h2>Invite Members</h2>
          <p class="section-desc">Invite teammates by email. They'll get an in-app notification if they already have an account.</p>
          <div class="card card-padded">
            <div class="flex gap-3 mb-4" style="flex-wrap:wrap;">
              <input class="input" id="invite-email" placeholder="teammate@example.com" style="flex:1; min-width:200px;">
              <select class="select" id="invite-role" style="width:140px;">
                <option value="member">Member</option>
                <option value="viewer">Viewer</option>
                ${this.isOwner() ? `<option value="admin">Admin</option>` : ""}
              </select>
              <button class="btn btn-primary" id="invite-send-btn">Send Invite</button>
            </div>
            ${this.invitations.length ? `
              <h3 class="mb-2" style="font-size:0.875rem;">Pending Invitations</h3>
              <div>${this.invitations.map((i) => `
                <div class="flex justify-between items-center" style="padding: var(--space-2) 0; border-bottom: 1px solid var(--color-border);">
                  <span class="text-small">${escapeHtml(i.email)} ${roleBadge(i.role)}</span>
                  <button class="btn btn-ghost btn-sm" data-revoke="${i.id}">Revoke</button>
                </div>
              `).join("")}</div>
            ` : `<p class="text-muted text-small">No pending invitations.</p>`}
          </div>
        </div>
      ` : ""}

      ${this.isOwner() ? `
        <div class="settings-section">
          <h2>Danger Zone</h2>
          <p class="section-desc">Irreversible and destructive actions.</p>
          <div class="card card-padded danger-zone">
            <div class="flex justify-between items-center" style="flex-wrap:wrap; gap: var(--space-3);">
              <div>
                <strong>Delete this workspace</strong>
                <p class="text-muted text-small">All projects, tasks, files, and data will be permanently deleted.</p>
              </div>
              <button class="btn btn-danger" id="delete-ws-btn">Delete Workspace</button>
            </div>
          </div>
        </div>
      ` : ""}
    `;

    qs("#ws-save-btn")?.addEventListener("click", () => this.saveGeneral());
    qs("#invite-send-btn")?.addEventListener("click", () => this.sendInvite());
    qs("#delete-ws-btn")?.addEventListener("click", () => this.confirmDeleteWorkspace());

    qsa("[data-revoke]", root).forEach((btn) => {
      btn.addEventListener("click", () => this.revokeInvite(parseInt(btn.dataset.revoke, 10)));
    });
    qsa("[data-role-select]", root).forEach((sel) => {
      sel.addEventListener("change", () => this.changeRole(parseInt(sel.dataset.roleSelect, 10), sel.value));
    });
    qsa("[data-remove-member]", root).forEach((btn) => {
      btn.addEventListener("click", () => this.removeMember(parseInt(btn.dataset.removeMember, 10)));
    });
  },

  memberRowHtml(m) {
    const isSelf = m.user.id === LoopdShell.currentUser.id;
    const canChangeThis = this.canManage() && !isSelf && m.role !== "owner";
    return `
      <div class="member-row">
        ${initialsAvatar(m.user)}
        <div class="member-info">
          <div class="m-name">${escapeHtml(m.user.name)}${isSelf ? " (you)" : ""}</div>
          <div class="m-email">${escapeHtml(m.user.email)}</div>
        </div>
        <div class="member-row-actions">
          ${canChangeThis ? `
            <select class="select btn-sm" style="height:32px; width:auto;" data-role-select="${m.id}">
              <option value="admin" ${m.role === "admin" ? "selected" : ""}>Admin</option>
              <option value="member" ${m.role === "member" ? "selected" : ""}>Member</option>
              <option value="viewer" ${m.role === "viewer" ? "selected" : ""}>Viewer</option>
            </select>
            <button class="btn btn-ghost btn-sm" data-remove-member="${m.id}" aria-label="Remove member">🗑</button>
          ` : roleBadge(m.role)}
        </div>
      </div>
    `;
  },

  async saveGeneral() {
    const name = qs("#ws-name").value.trim();
    if (!name) { showToast("Workspace name is required.", "error"); return; }
    const btn = qs("#ws-save-btn");
    setButtonLoading(btn, true, "Saving…");
    try {
      const res = await Api.put(`/organizations/${this.org.id}`, { name, description: qs("#ws-desc").value.trim() });
      this.org = { ...this.org, ...res.organization };
      showToast("Workspace updated.", "success");
      // Update cached org list so sidebar reflects new name without full reload
      const idx = LoopdShell.organizations.findIndex((o) => o.id === this.org.id);
      if (idx >= 0) LoopdShell.organizations[idx].name = name;
    } catch (err) {
      showError(err);
    } finally {
      setButtonLoading(btn, false);
    }
  },

  async sendInvite() {
    const email = qs("#invite-email").value.trim();
    const role = qs("#invite-role").value;
    if (!email) { showToast("Please enter an email address.", "error"); return; }
    const btn = qs("#invite-send-btn");
    setButtonLoading(btn, true, "Sending…");
    try {
      await Api.post(`/organizations/${this.org.id}/invite`, { email, role });
      showToast("Invitation sent.", "success");
      qs("#invite-email").value = "";
      this.init();
    } catch (err) {
      showError(err);
      setButtonLoading(btn, false);
    }
  },

  async revokeInvite(inviteId) {
    try {
      await Api.del(`/organizations/${this.org.id}/invitations/${inviteId}`);
      showToast("Invitation revoked.", "success");
      this.init();
    } catch (err) {
      showError(err);
    }
  },

  async changeRole(membershipId, role) {
    try {
      await Api.put(`/organizations/${this.org.id}/members/${membershipId}`, { role });
      showToast("Member role updated.", "success");
      this.init();
    } catch (err) {
      showError(err);
      this.init();
    }
  },

  removeMember(membershipId) {
    const member = this.members.find((m) => m.id === membershipId);
    confirmDialog({
      title: "Remove member?",
      message: `${member?.user?.name || "This member"} will lose access to this workspace immediately.`,
      confirmLabel: "Remove Member",
      onConfirm: async () => {
        await Api.del(`/organizations/${this.org.id}/members/${membershipId}`);
        showToast("Member removed.", "success");
        this.init();
      },
    });
  },

  confirmDeleteWorkspace() {
    confirmDialog({
      title: "Delete this workspace?",
      message: `This will permanently delete "${this.org.name}" including all projects, tasks, files, and comments. This cannot be undone.`,
      confirmLabel: "Delete Workspace",
      onConfirm: async () => {
        await Api.del(`/organizations/${this.org.id}`);
        showToast("Workspace deleted.", "success");
        localStorage.removeItem("loopd_active_org");
        window.location.href = "/dashboard.html";
      },
    });
  },
};

window.LoopdSettings = LoopdSettings;

})();
