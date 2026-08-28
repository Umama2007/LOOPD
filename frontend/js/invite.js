(function () {
/**
 * Invitation landing page. Shown when someone clicks an invite link.
 * Handles three cases: not logged in (offer register/login with email
 * prefilled), logged in with matching email (accept), logged in with
 * different email (explain mismatch).
 */
const { escapeHtml, roleBadge, showToast, showError, setButtonLoading, qs } = window.LoopdCommon;

const LoopdInvite = {
  async init() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const root = qs("#invite-root");

    if (!token) {
      root.innerHTML = this.errorCard("Invalid invitation link.", "This invitation link is missing or malformed.");
      return;
    }

    let invitation;
    try {
      const res = await Api.get(`/organizations/invitations/${token}`);
      invitation = res.invitation;
    } catch (err) {
      root.innerHTML = this.errorCard("Invitation not found.", err.message);
      return;
    }

    if (invitation.status !== "pending") {
      root.innerHTML = this.errorCard(
        `This invitation is ${invitation.status}.`,
        invitation.status === "accepted" ? "This invitation has already been used." : "Please ask for a new invitation."
      );
      return;
    }

    let currentUser = null;
    try {
      const me = await Api.get("/auth/me");
      currentUser = me.user;
    } catch (err) { /* not logged in */ }

    if (!currentUser) {
      root.innerHTML = this.notLoggedInCard(invitation, token);
      return;
    }

    if (currentUser.email !== invitation.email) {
      root.innerHTML = this.mismatchCard(invitation, currentUser);
      return;
    }

    root.innerHTML = this.acceptCard(invitation);
    qs("#accept-invite-btn").addEventListener("click", async () => {
      const btn = qs("#accept-invite-btn");
      setButtonLoading(btn, true, "Joining…");
      try {
        const res = await Api.post(`/organizations/invitations/${token}/accept`);
        showToast(`You've joined ${res.organization.name}!`, "success");
        localStorage.setItem("loopd_active_org", String(res.organization.id));
        window.location.href = "/dashboard.html";
      } catch (err) {
        showError(err);
        setButtonLoading(btn, false);
      }
    });

    const logoutBtn = qs("#logout-and-retry");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        try {
          await Api.post("/auth/logout");
          window.location.reload();
        } catch (err) {
          showError(err);
        }
      });
    }
  },

  cardShell(inner) {
    return `<div class="auth-card">${inner}</div>`;
  },

  errorCard(title, message) {
    return this.cardShell(`
      <h1 class="auth-title">${escapeHtml(title)}</h1>
      <p class="auth-sub">${escapeHtml(message)}</p>
      <a class="btn btn-primary btn-block" href="/">Go to LOOPD</a>
    `);
  },

  acceptCard(invitation) {
    return this.cardShell(`
      <h1 class="auth-title">You're invited!</h1>
      <p class="auth-sub">Join <strong>${escapeHtml(invitation.organizationName)}</strong> as ${roleBadge(invitation.role)}.</p>
      <button class="btn btn-primary btn-lg btn-block" id="accept-invite-btn">Accept Invitation</button>
    `);
  },

  notLoggedInCard(invitation, token) {
    return this.cardShell(`
      <h1 class="auth-title">You're invited!</h1>
      <p class="auth-sub">Join <strong>${escapeHtml(invitation.organizationName)}</strong> as ${roleBadge(invitation.role)}. Create an account or log in with <strong>${escapeHtml(invitation.email)}</strong> to accept.</p>
      <div class="flex flex-col gap-2">
        <a class="btn btn-primary btn-lg btn-block" href="/register.html?email=${encodeURIComponent(invitation.email)}&invite=${encodeURIComponent(token)}">Create Account</a>
        <a class="btn btn-secondary btn-lg btn-block" href="/login.html?invite=${encodeURIComponent(token)}">Log In</a>
      </div>
    `);
  },

  mismatchCard(invitation, currentUser) {
    return this.cardShell(`
      <h1 class="auth-title">Wrong account</h1>
      <p class="auth-sub">This invitation was sent to <strong>${escapeHtml(invitation.email)}</strong>, but you're logged in as <strong>${escapeHtml(currentUser.email)}</strong>.</p>
      <button class="btn btn-secondary btn-block" id="logout-and-retry">Log out and switch accounts</button>
    `);
  },
};

window.LoopdInvite = LoopdInvite;

})();
