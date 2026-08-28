(function () {
/**
 * LOOPD app shell — renders the sidebar + topbar used on every
 * authenticated page, handles workspace switching, the notification
 * bell, and global search. Exposes `LoopdShell.init()` for pages to call.
 */
const { showToast, showError, escapeHtml, initialsAvatar, timeAgo, debounce, setupDropdown, qs, qsa } = window.LoopdCommon;

const LoopdShell = {
  currentUser: null,
  organizations: [],
  activeOrgId: null,

  async init(activeNav) {
    try {
      const meRes = await Api.get("/auth/me");
      this.currentUser = meRes.user;
    } catch (err) {
      window.location.href = "/login.html";
      return null;
    }

    try {
      const orgsRes = await Api.get("/organizations");
      this.organizations = orgsRes.organizations || [];
    } catch (err) {
      this.organizations = [];
    }

    const stored = localStorage.getItem("loopd_active_org");
    if (stored && this.organizations.some((o) => String(o.id) === stored)) {
      this.activeOrgId = parseInt(stored, 10);
    } else if (this.organizations.length > 0) {
      this.activeOrgId = this.organizations[0].id;
    } else {
      this.activeOrgId = null;
    }

    this._activeNavCache = activeNav;
    this.renderShell(activeNav);
    this.refreshNotificationCount();
    return { user: this.currentUser, orgs: this.organizations, activeOrgId: this.activeOrgId };
  },

  getActiveOrg() {
    return this.organizations.find((o) => o.id === this.activeOrgId) || null;
  },

  setActiveOrg(orgId) {
    this.activeOrgId = orgId;
    localStorage.setItem("loopd_active_org", String(orgId));
    window.location.href = "/dashboard.html";
  },

  logoSvg(size = 28) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#7C5CFF"/>
      <path d="M10 20c0-4 2.5-7 6-7s6 3 6 7" stroke="#FAFAF8" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="10" cy="20" r="2.2" fill="#C7F36B"/>
      <circle cx="22" cy="20" r="2.2" fill="#FAFAF8"/>
    </svg>`;
  },

  navItems(activeNav, unreadCount) {
    const items = [
      { key: "home", href: "/dashboard.html", label: "Home", icon: "M3 10l7-7 7 7M5 9v8a1 1 0 001 1h3v-5h4v5h3a1 1 0 001-1V9" },
      { key: "tasks", href: "/task.html?mine=1", label: "My Tasks", icon: "M4 6h12M4 10h12M4 14h8" },
      { key: "projects", href: "/workspace.html", label: "Projects", icon: "M4 5a1 1 0 011-1h4l2 2h5a1 1 0 011 1v8a1 1 0 01-1 1H5a1 1 0 01-1-1V5z" },
      { key: "notifications", href: "/notifications.html", label: "Notifications", icon: "M10 3a5 5 0 00-5 5v3l-1.5 3h13L15 11V8a5 5 0 00-5-5zM8 17a2 2 0 004 0" },
      { key: "team", href: "/settings.html#members", label: "Team", icon: "M6 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM14 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2 16c0-2.5 2-4.5 4.5-4.5S11 13.5 11 16M9.5 11.7c.6-.4 1.3-.7 2-.7 2.5 0 4.5 2 4.5 4.5" },
      { key: "settings", href: "/settings.html", label: "Settings", icon: "M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M16.5 10a6.4 6.4 0 00-.1-1.1l1.6-1.2-1.5-2.6-1.9.7a6.5 6.5 0 00-1.9-1.1L12.3 2h-3l-.4 2.7a6.5 6.5 0 00-1.9 1.1l-1.9-.7-1.5 2.6L5.2 9A6.4 6.4 0 005.1 10c0 .4 0 .7.1 1.1l-1.6 1.2 1.5 2.6 1.9-.7c.6.5 1.2.9 1.9 1.1l.4 2.7h3l.4-2.7a6.5 6.5 0 001.9-1.1l1.9.7 1.5-2.6-1.6-1.2c.1-.4.1-.7.1-1.1z" },
    ];
    return items.map((item) => {
      const isActive = item.key === activeNav;
      const badge = item.key === "notifications" && unreadCount > 0 ? `<span class="nav-badge">${unreadCount > 99 ? "99+" : unreadCount}</span>` : "";
      return `<a class="nav-item ${isActive ? "active" : ""}" href="${item.href}">
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="${item.icon}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        ${item.label}${badge}
      </a>`;
    }).join("");
  },

  renderShell(activeNav) {
    const shellRoot = document.getElementById("app-shell-root");
    if (!shellRoot) return;

    const org = this.getActiveOrg();
    const user = this.currentUser;

    shellRoot.innerHTML = `
      <div class="sidebar-scrim" id="sidebar-scrim"></div>
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-logo">${this.logoSvg()} LOOPD</div>

        <div class="workspace-switcher">
          <button class="workspace-switcher-btn" id="ws-switcher-btn" aria-haspopup="true" aria-expanded="false">
            <span class="workspace-icon">${org ? escapeHtml(org.name.charAt(0).toUpperCase()) : "+"}</span>
            <span class="workspace-name-block">
              <span class="ws-name">${org ? escapeHtml(org.name) : "No workspace"}</span>
              <span class="ws-role">${org ? escapeHtml(org.myRole) : "Create one"}</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 12 8" fill="none"><path d="M1 1.5L6 6.5L11 1.5" stroke="#737373" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <div class="workspace-menu" id="ws-menu">
            ${this.organizations.map((o) => `
              <button class="workspace-menu-item ${o.id === this.activeOrgId ? "active" : ""}" data-org-id="${o.id}">
                <span class="workspace-icon" style="width:24px;height:24px;font-size:0.6875rem;">${escapeHtml(o.name.charAt(0).toUpperCase())}</span>
                ${escapeHtml(o.name)}
              </button>
            `).join("")}
            <div class="dropdown-divider"></div>
            <button class="workspace-menu-item" id="create-ws-btn">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
              Create workspace
            </button>
          </div>
        </div>

        <nav class="sidebar-nav" id="sidebar-nav">${this.navItems(activeNav, 0)}</nav>

        <div class="sidebar-footer">
          <button class="profile-mini" id="profile-mini-btn">
            ${initialsAvatar(user, "avatar-sm")}
            <span class="profile-mini-text">
              <span class="p-name">${escapeHtml(user.name)}</span>
              <span class="p-email">${escapeHtml(user.email)}</span>
            </span>
          </button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <button class="icon-btn mobile-menu-btn" id="mobile-menu-btn" aria-label="Open menu">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          </button>
          <div class="topbar-search">
            <span class="search-icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.6"/><path d="M14 14l-3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></span>
            <input type="search" id="global-search-input" placeholder="Search projects, tasks, people…" aria-label="Search">
            <div class="topbar-search-results hidden" id="search-results"></div>
          </div>
          <div class="topbar-actions">
            <button class="btn btn-primary btn-sm" id="new-btn">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              <span class="btn-label">New</span>
            </button>
            <button class="icon-btn" id="notif-bell-btn" aria-label="Notifications">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 3a5 5 0 00-5 5v3l-1.5 3h13L15 11V8a5 5 0 00-5-5zM8 17a2 2 0 004 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              <span class="badge-count hidden" id="notif-dot"></span>
            </button>
          </div>
        </header>
        <div id="page-body"></div>
      </div>
    `;

    // Sidebar mobile toggle
    const sidebar = qs("#sidebar");
    const scrim = qs("#sidebar-scrim");
    qs("#mobile-menu-btn")?.addEventListener("click", () => {
      sidebar.classList.add("open");
      scrim.classList.add("open");
    });
    scrim?.addEventListener("click", () => {
      sidebar.classList.remove("open");
      scrim.classList.remove("open");
    });

    // Workspace switcher
    const wsBtn = qs("#ws-switcher-btn");
    const wsMenu = qs("#ws-menu");
    if (wsBtn && wsMenu) setupDropdown(wsBtn, wsMenu);
    qsa(".workspace-menu-item[data-org-id]").forEach((btn) => {
      btn.addEventListener("click", () => this.setActiveOrg(parseInt(btn.dataset.orgId, 10)));
    });
    qs("#create-ws-btn")?.addEventListener("click", () => this.openCreateWorkspaceModal());

    // Profile menu
    qs("#profile-mini-btn")?.addEventListener("click", () => this.openProfileMenu());

    // New button
    qs("#new-btn")?.addEventListener("click", () => this.openNewMenu());

    // Notifications
    qs("#notif-bell-btn")?.addEventListener("click", () => { window.location.href = "/notifications.html"; });

    // Search
    const searchInput = qs("#global-search-input");
    const searchResults = qs("#search-results");
    if (searchInput) {
      const runSearch = debounce(async (q) => {
        if (!q.trim() || !this.activeOrgId) {
          searchResults.classList.add("hidden");
          return;
        }
        try {
          const res = await Api.get(`/search?organizationId=${this.activeOrgId}&q=${encodeURIComponent(q)}`);
          this.renderSearchResults(res, searchResults);
        } catch (err) {
          searchResults.classList.add("hidden");
        }
      }, 300);
      searchInput.addEventListener("input", (e) => runSearch(e.target.value));
      document.addEventListener("click", (e) => {
        if (!searchResults.contains(e.target) && e.target !== searchInput) {
          searchResults.classList.add("hidden");
        }
      });
    }
  },

  renderSearchResults(res, container) {
    const { projects = [], tasks = [], people = [] } = res;
    if (!projects.length && !tasks.length && !people.length) {
      container.innerHTML = `<div style="padding: var(--space-4); text-align:center; color: var(--color-text-muted); font: var(--text-small);">No results found.</div>`;
      container.classList.remove("hidden");
      return;
    }
    let html = "";
    if (projects.length) {
      html += `<div class="search-group-label">Projects</div>`;
      projects.forEach((p) => {
        html += `<a class="search-result-item" href="/project.html?id=${p.id}"><span class="sr-title">${escapeHtml(p.name)}</span></a>`;
      });
    }
    if (tasks.length) {
      html += `<div class="search-group-label">Tasks</div>`;
      tasks.forEach((t) => {
        html += `<a class="search-result-item" href="/task.html?id=${t.id}"><span><span class="sr-title">${escapeHtml(t.title)}</span><br><span class="sr-meta">${escapeHtml(t.projectName || "")}</span></span></a>`;
      });
    }
    if (people.length) {
      html += `<div class="search-group-label">People</div>`;
      people.forEach((u) => {
        html += `<div class="search-result-item">${initialsAvatar(u, "avatar-sm")}<span><span class="sr-title">${escapeHtml(u.name)}</span><br><span class="sr-meta">${escapeHtml(u.email)}</span></span></div>`;
      });
    }
    container.innerHTML = html;
    container.classList.remove("hidden");
  },

  async refreshNotificationCount() {
    try {
      const res = await Api.get("/notifications?unread=true");
      const count = res.unreadCount || 0;
      const dot = qs("#notif-dot");
      if (dot) dot.classList.toggle("hidden", count === 0);
      // Update sidebar nav badge
      const nav = qs("#sidebar-nav");
      if (nav) nav.innerHTML = this.navItems(this._activeNavCache, count);
    } catch (err) { /* silent */ }
  },

  openProfileMenu() {
    const { close } = window.LoopdCommon.openModal({
      title: "Account",
      bodyHtml: `
        <div class="flex items-center gap-3 mb-4">
          ${initialsAvatar(this.currentUser, "avatar-lg")}
          <div>
            <div style="font-weight:700;">${escapeHtml(this.currentUser.name)}</div>
            <div class="text-muted text-small">${escapeHtml(this.currentUser.email)}</div>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary w-full" id="go-profile-btn">View Profile</button>
        <button class="btn btn-danger w-full" id="logout-btn">Log Out</button>
      `,
      onMount: (el) => {
        el.querySelector("#go-profile-btn").addEventListener("click", () => { window.location.href = "/profile.html"; });
        el.querySelector("#logout-btn").addEventListener("click", async () => {
          try {
            await Api.post("/auth/logout");
            window.location.href = "/login.html";
          } catch (err) {
            showError(err);
          }
        });
      },
    });
  },

  openNewMenu() {
    if (!this.activeOrgId) {
      this.openCreateWorkspaceModal();
      return;
    }
    const { close } = window.LoopdCommon.openModal({
      title: "Create new",
      bodyHtml: `<div class="flex flex-col gap-2">
        <button class="btn btn-secondary w-full" id="new-project-opt" style="justify-content:flex-start;">📁 New Project</button>
        <button class="btn btn-secondary w-full" id="new-task-opt" style="justify-content:flex-start;">✓ New Task</button>
        <button class="btn btn-secondary w-full" id="new-invite-opt" style="justify-content:flex-start;">✉ Invite Teammate</button>
        <button class="btn btn-secondary w-full" id="new-ws-opt" style="justify-content:flex-start;">🏢 New Workspace</button>
      </div>`,
      onMount: (el) => {
        el.querySelector("#new-project-opt").addEventListener("click", () => {
          close();
          if (window.LoopdProjects && window.LoopdProjects.openCreateModal) window.LoopdProjects.openCreateModal();
          else window.location.href = "/workspace.html?new=1";
        });
        el.querySelector("#new-task-opt").addEventListener("click", async () => {
          close();
          if (window.LoopdTasks && window.LoopdTasks.openCreateModal) {
            let projects = [];
            try {
              const res = await Api.get(`/projects?organizationId=${this.activeOrgId}`);
              projects = res.projects || [];
            } catch (err) { /* ignore, modal will show empty select */ }
            if (!projects.length) {
              showToast("Create a project first before adding tasks.", "info");
              return;
            }
            await window.LoopdTasks.loadMembersFor(this.activeOrgId);
            window.LoopdTasks.openCreateModal(null, projects);
          } else {
            window.location.href = "/workspace.html";
          }
        });
        el.querySelector("#new-invite-opt").addEventListener("click", () => {
          close();
          window.location.href = "/settings.html#members";
        });
        el.querySelector("#new-ws-opt").addEventListener("click", () => {
          close();
          this.openCreateWorkspaceModal();
        });
      },
    });
  },

  openCreateWorkspaceModal() {
    const { close } = window.LoopdCommon.openModal({
      title: "Create a workspace",
      bodyHtml: `
        <div class="field">
          <label class="field-label" for="new-ws-name">Workspace name</label>
          <input class="input" id="new-ws-name" placeholder="e.g. Acme Studio" maxlength="150" autofocus>
          <span class="field-error" id="new-ws-name-error"></span>
        </div>
        <div class="field">
          <label class="field-label" for="new-ws-desc">Description <span class="text-faint">(optional)</span></label>
          <textarea class="input" id="new-ws-desc" placeholder="What's this workspace for?"></textarea>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" id="create-ws-submit">Create Workspace</button>`,
      onMount: (el) => {
        el.querySelector("[data-cancel]").addEventListener("click", () => close());
        el.querySelector("#create-ws-submit").addEventListener("click", async () => {
          const name = el.querySelector("#new-ws-name").value.trim();
          const errorEl = el.querySelector("#new-ws-name-error");
          if (!name) {
            errorEl.textContent = "Workspace name is required.";
            el.querySelector("#new-ws-name").closest(".field").classList.add("has-error");
            return;
          }
          const btn = el.querySelector("#create-ws-submit");
          window.LoopdCommon.setButtonLoading(btn, true);
          try {
            const description = el.querySelector("#new-ws-desc").value.trim();
            const res = await Api.post("/organizations", { name, description });
            showToast("Workspace created successfully.", "success");
            localStorage.setItem("loopd_active_org", String(res.organization.id));
            window.location.href = "/dashboard.html";
          } catch (err) {
            showError(err);
            window.LoopdCommon.setButtonLoading(btn, false);
          }
        });
      },
    });
  },

};

window.LoopdShell = LoopdShell;

})();
