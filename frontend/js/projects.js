(function () {
/**
 * Projects: workspace listing (grid + filters) and the create/edit modal
 * used from the dashboard, "New" menu, and the workspace page itself.
 */
const { escapeHtml, statusBadge, priorityBadge, formatDate, showToast, showError, setButtonLoading, debounce, qs, qsa, openModal, confirmDialog } = window.LoopdCommon;

const LoopdProjects = {
  _members: [],

  async initWorkspacePage() {
    const shellData = await LoopdShell.init("projects");
    if (!shellData) return;

    const pageBody = qs("#page-body");

    if (!LoopdShell.activeOrgId) {
      pageBody.innerHTML = `<div class="page-content"><div class="state-block card"><h3>No workspace yet</h3><p>Create a workspace to start adding projects.</p></div></div>`;
      return;
    }

    pageBody.innerHTML = `
      <div class="page-content">
        <div class="page-header">
          <div>
            <h1>Projects</h1>
            <p class="text-muted">All projects in ${escapeHtml(LoopdShell.getActiveOrg()?.name || "")}.</p>
          </div>
          <div class="page-header-actions">
            <button class="btn btn-primary" id="ws-new-project-btn">+ New Project</button>
          </div>
        </div>

        <div class="filter-bar">
          <div class="search-field">
            <span class="search-icon"><svg width="14" height="14" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.6"/><path d="M14 14l-3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></span>
            <input class="input" type="search" id="proj-search" placeholder="Search projects…">
          </div>
          <select class="select" id="proj-status-filter">
            <option value="all">All statuses</option>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
          </select>
          <select class="select" id="proj-priority-filter">
            <option value="all">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <select class="select" id="proj-sort">
            <option value="created_desc">Newest first</option>
            <option value="due_date">Due date</option>
            <option value="priority">Priority</option>
            <option value="name">Name</option>
          </select>
        </div>

        <div id="proj-loading" class="state-block"><span class="spinner spinner-lg"></span></div>
        <div id="proj-grid" class="projects-grid hidden"></div>
      </div>
    `;

    qs("#ws-new-project-btn").addEventListener("click", () => this.openCreateModal());

    const load = debounce(() => this.loadProjects(), 250);
    qs("#proj-search").addEventListener("input", load);
    qs("#proj-status-filter").addEventListener("change", load);
    qs("#proj-priority-filter").addEventListener("change", load);
    qs("#proj-sort").addEventListener("change", load);

    await this.loadMembers();
    this.loadProjects();

    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") this.openCreateModal();
  },

  async loadMembers() {
    if (!LoopdShell.activeOrgId) return;
    try {
      const res = await Api.get(`/organizations/${LoopdShell.activeOrgId}/members`);
      this._members = res.members || [];
    } catch (err) {
      this._members = [];
    }
  },

  async loadProjects() {
    const grid = qs("#proj-grid");
    const loading = qs("#proj-loading");
    if (!grid) return;
    loading.classList.remove("hidden");
    grid.classList.add("hidden");

    const q = qs("#proj-search")?.value.trim() || "";
    const status = qs("#proj-status-filter")?.value || "all";
    const priority = qs("#proj-priority-filter")?.value || "all";
    const sort = qs("#proj-sort")?.value || "created_desc";

    const params = new URLSearchParams({
      organizationId: LoopdShell.activeOrgId, status, priority, sort,
    });
    if (q) params.set("q", q);

    try {
      const res = await Api.get(`/projects?${params.toString()}`);
      this.renderGrid(res.projects || []);
    } catch (err) {
      loading.innerHTML = `<p class="text-muted">${escapeHtml(err.message)}</p>`;
    }
  },

  renderGrid(projects) {
    const loading = qs("#proj-loading");
    const grid = qs("#proj-grid");
    loading.classList.add("hidden");
    grid.classList.remove("hidden");

    if (!projects.length) {
      grid.classList.add("hidden");
      loading.classList.remove("hidden");
      loading.innerHTML = `
        <div class="state-icon"><svg width="24" height="24" viewBox="0 0 20 20" fill="none"><path d="M4 5a1 1 0 011-1h4l2 2h5a1 1 0 011 1v8a1 1 0 01-1 1H5a1 1 0 01-1-1V5z" stroke="currentColor" stroke-width="1.6"/></svg></div>
        <h3>No projects found</h3>
        <p>Try adjusting your filters, or create a new project.</p>
      `;
      return;
    }

    grid.innerHTML = projects.map((p) => `
      <div class="card project-card card-interactive" data-id="${p.id}">
        <div class="project-card-top">
          <div>
            <h3>${escapeHtml(p.name)}</h3>
          </div>
          ${priorityBadge(p.priority)}
        </div>
        <p class="p-desc">${escapeHtml(p.description || "No description yet.")}</p>
        <div>
          <div class="progress" style="margin-bottom:6px;"><div class="progress-fill" style="width:${p.progress}%"></div></div>
          <span class="text-caption">${p.progress}% · ${p.completedTaskCount}/${p.taskCount} tasks</span>
        </div>
        <div class="project-card-footer">
          ${statusBadge(p.status, "status")}
          <span class="project-card-meta">${p.dueDate ? `Due ${formatDate(p.dueDate)}` : "No due date"}</span>
        </div>
      </div>
    `).join("");

    qsa(".project-card[data-id]", grid).forEach((card) => {
      card.addEventListener("click", () => { window.location.href = `/project.html?id=${card.dataset.id}`; });
    });
  },

  memberOptionsHtml(selectedIds = []) {
    return this._members.map((m) => `
      <label class="checkbox-row">
        <input type="checkbox" value="${m.userId}" ${selectedIds.includes(m.userId) ? "checked" : ""}>
        ${escapeHtml(m.user.name)}
      </label>
    `).join("");
  },

  openCreateModal() {
    if (!LoopdShell.activeOrgId) {
      showToast("Create a workspace first.", "info");
      return;
    }
    const { close } = openModal({
      title: "New Project",
      wide: true,
      bodyHtml: `
        <div class="field">
          <label class="field-label" for="np-name">Project name</label>
          <input class="input" id="np-name" placeholder="e.g. Website Revamp" maxlength="150">
          <span class="field-error" id="np-name-error"></span>
        </div>
        <div class="field">
          <label class="field-label" for="np-desc">Description</label>
          <textarea class="input" id="np-desc" placeholder="What's this project about?"></textarea>
        </div>
        <div class="two-col-form">
          <div class="field">
            <label class="field-label" for="np-status">Status</label>
            <select class="select" id="np-status">
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="np-priority">Priority</label>
            <select class="select" id="np-priority">
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="np-start">Start date</label>
            <input class="input" type="date" id="np-start">
          </div>
          <div class="field">
            <label class="field-label" for="np-due">Due date</label>
            <input class="input" type="date" id="np-due">
          </div>
        </div>
        <div class="field">
          <label class="field-label">Team members</label>
          <div style="max-height:140px; overflow-y:auto; border:1px solid var(--color-border); border-radius: var(--radius-md); padding: var(--space-3);">
            ${this.memberOptionsHtml()}
          </div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" id="np-submit">Create Project</button>`,
      onMount: (el) => {
        el.querySelector("[data-cancel]").addEventListener("click", () => close());
        el.querySelector("#np-submit").addEventListener("click", async () => {
          el.querySelector("#np-name").closest(".field").classList.remove("has-error");
          const name = el.querySelector("#np-name").value.trim();
          if (!name) {
            el.querySelector("#np-name-error").textContent = "Project name is required.";
            el.querySelector("#np-name").closest(".field").classList.add("has-error");
            return;
          }
          const memberIds = qsa('input[type="checkbox"]:checked', el).map((c) => parseInt(c.value, 10));
          const btn = el.querySelector("#np-submit");
          setButtonLoading(btn, true, "Creating…");
          try {
            const res = await Api.post("/projects", {
              organizationId: LoopdShell.activeOrgId,
              name,
              description: el.querySelector("#np-desc").value.trim(),
              status: el.querySelector("#np-status").value,
              priority: el.querySelector("#np-priority").value,
              startDate: el.querySelector("#np-start").value || null,
              dueDate: el.querySelector("#np-due").value || null,
              memberIds,
            });
            showToast("Project created successfully.", "success");
            close();
            window.location.href = `/project.html?id=${res.project.id}`;
          } catch (err) {
            showError(err);
            setButtonLoading(btn, false);
          }
        });
      },
    });
  },

  openEditModal(project, onSaved) {
    const { close } = openModal({
      title: "Edit Project",
      wide: true,
      bodyHtml: `
        <div class="field">
          <label class="field-label" for="ep-name">Project name</label>
          <input class="input" id="ep-name" value="${escapeHtml(project.name)}" maxlength="150">
          <span class="field-error" id="ep-name-error"></span>
        </div>
        <div class="field">
          <label class="field-label" for="ep-desc">Description</label>
          <textarea class="input" id="ep-desc">${escapeHtml(project.description || "")}</textarea>
        </div>
        <div class="two-col-form">
          <div class="field">
            <label class="field-label" for="ep-status">Status</label>
            <select class="select" id="ep-status">
              <option value="planning" ${project.status === "planning" ? "selected" : ""}>Planning</option>
              <option value="active" ${project.status === "active" ? "selected" : ""}>Active</option>
              <option value="on_hold" ${project.status === "on_hold" ? "selected" : ""}>On Hold</option>
              <option value="completed" ${project.status === "completed" ? "selected" : ""}>Completed</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="ep-priority">Priority</label>
            <select class="select" id="ep-priority">
              <option value="low" ${project.priority === "low" ? "selected" : ""}>Low</option>
              <option value="medium" ${project.priority === "medium" ? "selected" : ""}>Medium</option>
              <option value="high" ${project.priority === "high" ? "selected" : ""}>High</option>
              <option value="urgent" ${project.priority === "urgent" ? "selected" : ""}>Urgent</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="ep-start">Start date</label>
            <input class="input" type="date" id="ep-start" value="${project.startDate || ""}">
          </div>
          <div class="field">
            <label class="field-label" for="ep-due">Due date</label>
            <input class="input" type="date" id="ep-due" value="${project.dueDate || ""}">
          </div>
        </div>
        <div class="field">
          <label class="field-label">Team members</label>
          <div style="max-height:140px; overflow-y:auto; border:1px solid var(--color-border); border-radius: var(--radius-md); padding: var(--space-3);">
            ${this.memberOptionsHtml((project.members || []).map((m) => m.id))}
          </div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" id="ep-submit">Save Changes</button>`,
      onMount: (el) => {
        el.querySelector("[data-cancel]").addEventListener("click", () => close());
        el.querySelector("#ep-submit").addEventListener("click", async () => {
          const name = el.querySelector("#ep-name").value.trim();
          if (!name) {
            el.querySelector("#ep-name-error").textContent = "Project name is required.";
            return;
          }
          const memberIds = qsa('input[type="checkbox"]:checked', el).map((c) => parseInt(c.value, 10));
          const btn = el.querySelector("#ep-submit");
          setButtonLoading(btn, true, "Saving…");
          try {
            const res = await Api.put(`/projects/${project.id}`, {
              name,
              description: el.querySelector("#ep-desc").value.trim(),
              status: el.querySelector("#ep-status").value,
              priority: el.querySelector("#ep-priority").value,
              startDate: el.querySelector("#ep-start").value || null,
              dueDate: el.querySelector("#ep-due").value || null,
              memberIds,
            });
            showToast("Project updated.", "success");
            close();
            if (onSaved) onSaved(res.project);
          } catch (err) {
            showError(err);
            setButtonLoading(btn, false);
          }
        });
      },
    });
  },

  confirmDelete(project, onDeleted) {
    confirmDialog({
      title: "Delete project?",
      message: `This will permanently delete "${project.name}" and all of its tasks, comments, and files. This cannot be undone.`,
      confirmLabel: "Delete Project",
      onConfirm: async () => {
        await Api.del(`/projects/${project.id}`);
        showToast("Project deleted.", "success");
        if (onDeleted) onDeleted();
      },
    });
  },
};

window.LoopdProjects = LoopdProjects;

})();
