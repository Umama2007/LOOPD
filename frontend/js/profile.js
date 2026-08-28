(function () {
/**
 * Profile page: view/update name + avatar color, change password,
 * list workspace memberships.
 */
const { escapeHtml, initialsAvatar, formatDateLong, roleBadge, showToast, showError, setButtonLoading, qs } = window.LoopdCommon;

const AVATAR_COLORS = ["#7C5CFF", "#A78BFA", "#2563EB", "#1E8E5A", "#B45309", "#DC2626", "#0EA5A5"];

const LoopdProfile = {
  async init() {
    const shellData = await LoopdShell.init(null);
    if (!shellData) return;

    const pageBody = qs("#page-body");
    pageBody.innerHTML = `<div class="page-content"><div class="state-block" id="profile-loading"><span class="spinner spinner-lg"></span></div><div id="profile-root" class="hidden"></div></div>`;

    try {
      const res = await Api.get("/users/me/profile");
      this.render(res.user);
    } catch (err) {
      qs("#profile-loading").innerHTML = `<p class="text-muted">${escapeHtml(err.message)}</p>`;
    }
  },

  render(user) {
    qs("#profile-loading").classList.add("hidden");
    const root = qs("#profile-root");
    root.classList.remove("hidden");

    root.innerHTML = `
      <div class="page-header"><div><h1>Profile</h1><p class="text-muted">Manage your personal information.</p></div></div>

      <div class="card card-padded mb-4">
        <div class="flex items-center gap-4 mb-4">
          ${initialsAvatar(user, "avatar-xl")}
          <div>
            <h3>${escapeHtml(user.name)}</h3>
            <p class="text-muted text-small">${escapeHtml(user.email)}</p>
            <p class="text-caption">Joined ${formatDateLong(user.createdAt.split("T")[0])}</p>
          </div>
        </div>
        <div class="field mb-4">
          <label class="field-label">Avatar color</label>
          <div class="flex gap-2">
            ${AVATAR_COLORS.map((c) => `<button class="avatar" data-color="${c}" style="background:${c}; ${c === user.avatarColor ? "outline:2px solid var(--color-text); outline-offset:2px;" : ""}" aria-label="Choose color ${c}"></button>`).join("")}
          </div>
        </div>
        <div class="field mb-4">
          <label class="field-label" for="profile-name">Full name</label>
          <input class="input" id="profile-name" value="${escapeHtml(user.name)}" maxlength="120">
        </div>
        <button class="btn btn-primary" id="profile-save-btn">Save Changes</button>
      </div>

      <div class="card card-padded mb-4">
        <h3 class="mb-4">Change Password</h3>
        <div class="field mb-3">
          <label class="field-label" for="pw-current">Current password</label>
          <input class="input" type="password" id="pw-current" autocomplete="current-password">
        </div>
        <div class="field mb-3">
          <label class="field-label" for="pw-new">New password</label>
          <input class="input" type="password" id="pw-new" autocomplete="new-password">
          <span class="field-hint">At least 8 characters.</span>
        </div>
        <button class="btn btn-secondary" id="pw-save-btn">Update Password</button>
      </div>

      <div class="card card-padded">
        <h3 class="mb-4">Your Workspaces</h3>
        <div class="flex flex-col gap-3">
          ${(user.memberships || []).map((m) => `
            <div class="flex justify-between items-center">
              <span style="font-weight:600;">${escapeHtml(m.organization.name)}</span>
              ${roleBadge(m.role)}
            </div>
          `).join("") || `<p class="text-muted text-small">No workspace memberships yet.</p>`}
        </div>
      </div>
    `;

    let selectedColor = user.avatarColor;
    window.LoopdCommon.qsa("[data-color]", root).forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedColor = btn.dataset.color;
        window.LoopdCommon.qsa("[data-color]", root).forEach((b) => { b.style.outline = "none"; });
        btn.style.outline = "2px solid var(--color-text)";
        btn.style.outlineOffset = "2px";
      });
    });

    qs("#profile-save-btn").addEventListener("click", async () => {
      const name = qs("#profile-name").value.trim();
      if (!name) { showToast("Name cannot be empty.", "error"); return; }
      const btn = qs("#profile-save-btn");
      setButtonLoading(btn, true, "Saving…");
      try {
        await Api.put("/users/me", { name, avatarColor: selectedColor });
        showToast("Profile updated.", "success");
        this.init();
      } catch (err) {
        showError(err);
        setButtonLoading(btn, false);
      }
    });

    qs("#pw-save-btn").addEventListener("click", async () => {
      const currentPassword = qs("#pw-current").value;
      const newPassword = qs("#pw-new").value;
      if (!currentPassword || !newPassword) {
        showToast("Please fill in both password fields.", "error");
        return;
      }
      const btn = qs("#pw-save-btn");
      setButtonLoading(btn, true, "Updating…");
      try {
        await Api.put("/users/me/password", { currentPassword, newPassword });
        showToast("Password updated successfully.", "success");
        qs("#pw-current").value = "";
        qs("#pw-new").value = "";
      } catch (err) {
        showError(err);
      } finally {
        setButtonLoading(btn, false);
      }
    });
  },
};

window.LoopdProfile = LoopdProfile;

})();
