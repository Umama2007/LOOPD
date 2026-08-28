(function () {
/**
 * Project detail page: overview, kanban board of tasks, files (via
 * tasks' attachments aggregated), people, and activity tabs.
 */
const { escapeHtml, initialsAvatar, timeAgo, formatDate, statusBadge, priorityBadge, showToast, showError, setButtonLoading, qs, qsa } = window.LoopdCommon;

const LoopdProjectDetail = {
  project: null,
  tasks: [],
  activeTab: "overview",
  currentUserRole: null,

  async init() {
    const shellData = await LoopdShell.init("projects");
    if (!shellData) return;

    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("id");
    const pageBody = qs("#page-body");

    if (!projectId) {
      pageBody.innerHTML = `<div class="page-content"><div class="state-block card"><h3>Project not found</h3></div></div>`;
      return;
    }

    pageBody.innerHTML = `<div class="page-content"><div class="state-block" id="pd-loading"><span class="spinner spinner-lg"></span></div><div id="pd-root" class="hidden"></div></div>`;

    try {
      const res = await Api.get(`/projects/${projectId}`);
      this.project = res.project;
      const org = LoopdShell.organizations.find((o) => o.id === this.project.organizationId);
      this.currentUserRole = org ? org.myRole : "viewer";
      await LoopdTasks.loadMembersFor(this.project.organizationId);
      const tasksRes = await Api.get(`/projects/${projectId}/tasks`);
      this.tasks = tasksRes.tasks || [];
      this.render();
    } catch (err) {
      qs("#pd-loading").innerHTML = `<div class="state-block"><h3>Couldn't load this project</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  },

  canManage() { return ["owner", "admin"].includes(this.currentUserRole); },
  canEdit() { return ["owner", "admin", "member"].includes(this.currentUserRole); },

  render() {
    qs("#pd-loading").classList.add("hidden");
    const root = qs("#pd-root");
    root.classList.remove("hidden");
    const p = this.project;

    root.innerHTML = `
      <div class="project-hero">
        <div class="project-hero-info">
          <h1>${escapeHtml(p.name)}</h1>
          <div class="project-hero-badges">${statusBadge(p.status, "status")}${priorityBadge(p.priority)}</div>
          <div class="project-hero-meta">
            ${p.startDate ? `<span>Start: <strong>${formatDate(p.startDate)}</strong></span>` : ""}
            ${p.dueDate ? `<span>Due: <strong>${formatDate(p.dueDate)}</strong></span>` : ""}
            <span>Team: <strong>${p.members.length} member${p.members.length === 1 ? "" : "s"}</strong></span>
          </div>
        </div>
        <div class="flex gap-2">
          ${this.canEdit() ? `<button class="btn btn-secondary" id="pd-edit-btn">Edit Project</button>` : ""}
          ${this.canManage() ? `<button class="btn btn-danger" id="pd-delete-btn">Delete</button>` : ""}
        </div>
      </div>

      <div class="project-progress-block card card-padded mb-4">
        <div class="flex justify-between items-center">
          <span class="text-small" style="font-weight:600;">Progress</span>
          <span class="text-small text-muted">${p.completedTaskCount}/${p.taskCount} tasks complete</span>
        </div>
        <div class="progress"><div class="progress-fill" style="width:${p.progress}%"></div></div>
        <span class="text-caption">${p.progress}% complete</span>
      </div>

      <div class="tabs mb-4">
        <button class="tab ${this.activeTab === "overview" ? "active" : ""}" data-tab="overview">Overview</button>
        <button class="tab ${this.activeTab === "tasks" ? "active" : ""}" data-tab="tasks">Tasks</button>
        <button class="tab ${this.activeTab === "files" ? "active" : ""}" data-tab="files">Files</button>
        <button class="tab ${this.activeTab === "people" ? "active" : ""}" data-tab="people">People</button>
        <button class="tab ${this.activeTab === "activity" ? "active" : ""}" data-tab="activity">Activity</button>
      </div>

      <div id="pd-tab-content"></div>
    `;

    qsa(".tab[data-tab]", root).forEach((t) => {
      t.addEventListener("click", () => { this.activeTab = t.dataset.tab; this.render(); });
    });
    qs("#pd-edit-btn")?.addEventListener("click", () => {
      window.LoopdProjects.openEditModal(p, (updated) => { this.project = updated; this.render(); });
    });
    qs("#pd-delete-btn")?.addEventListener("click", () => {
      window.LoopdProjects.confirmDelete(p, () => { window.location.href = "/workspace.html"; });
    });

    this.renderTabContent();
  },

  renderTabContent() {
    const container = qs("#pd-tab-content");
    if (this.activeTab === "overview") this.renderOverview(container);
    else if (this.activeTab === "tasks") this.renderTasksTab(container);
    else if (this.activeTab === "files") this.renderFilesTab(container);
    else if (this.activeTab === "people") this.renderPeopleTab(container);
    else if (this.activeTab === "activity") this.renderActivityTab(container);
  },

  renderOverview(container) {
    const p = this.project;
    container.innerHTML = `
      <div class="card card-padded mb-4">
        <h3 class="mb-2">Description</h3>
        <p class="text-muted">${p.description ? escapeHtml(p.description) : "No description yet."}</p>
      </div>
      <div class="card card-padded">
        <h3 class="mb-4">Task Breakdown</h3>
        <div id="overview-breakdown" class="flex flex-col gap-2"></div>
      </div>
    `;
    const counts = { todo: 0, in_progress: 0, review: 0, done: 0 };
    this.tasks.forEach((t) => { counts[t.status] = (counts[t.status] || 0) + 1; });
    const breakdown = qs("#overview-breakdown", container);
    breakdown.innerHTML = Object.entries(counts).map(([status, count]) => `
      <div class="flex justify-between items-center text-small">
        ${statusBadge(status, "status")}
        <strong>${count}</strong>
      </div>
    `).join("");
  },

  renderTasksTab(container) {
    container.innerHTML = `
      <div class="flex justify-between items-center mb-4">
        <span class="text-muted text-small">${this.tasks.length} task${this.tasks.length === 1 ? "" : "s"}</span>
        ${this.canEdit() ? `<button class="btn btn-primary btn-sm" id="pd-new-task-btn">+ New Task</button>` : ""}
      </div>
      <div id="pd-kanban"></div>
    `;
    qs("#pd-new-task-btn")?.addEventListener("click", () => {
      LoopdTasks.openCreateModal(this.project.id, null, (task) => {
        this.tasks.unshift(task);
        this.project.taskCount = this.tasks.length;
        this.renderTasksTab(container);
      });
    });

    LoopdTasks.renderKanbanBoard(qs("#pd-kanban", container), this.tasks, {
      onCardClick: (taskId) => { window.location.href = `/task.html?id=${taskId}`; },
      onStatusChange: async (taskId, newStatus) => {
        const task = this.tasks.find((t) => t.id === taskId);
        if (!task || task.status === newStatus) return;
        const prevStatus = task.status;
        task.status = newStatus; // optimistic
        this.renderTasksTab(container);
        try {
          const res = await Api.put(`/tasks/${taskId}`, { status: newStatus });
          Object.assign(task, res.task);
          this.recomputeProgress();
          showToast("Task status updated.", "success", 1500);
        } catch (err) {
          task.status = prevStatus;
          this.renderTasksTab(container);
          showError(err);
        }
      },
    });
  },

  recomputeProgress() {
    const total = this.tasks.length;
    const done = this.tasks.filter((t) => t.status === "done").length;
    this.project.taskCount = total;
    this.project.completedTaskCount = done;
    this.project.progress = total === 0 ? 0 : Math.round((done / total) * 100);
    const bar = qs(".project-progress-block .progress-fill");
    if (bar) bar.style.width = `${this.project.progress}%`;
    const caption = qs(".project-progress-block .text-caption");
    if (caption) caption.textContent = `${this.project.progress}% complete`;
    const countLabel = qs(".project-progress-block .text-muted");
    if (countLabel) countLabel.textContent = `${done}/${total} tasks complete`;
  },

  renderFilesTab(container) {
    container.innerHTML = `<div class="card card-padded"><span class="spinner"></span></div>`;
    // Aggregate attachments across all tasks in the project
    Promise.all(this.tasks.map((t) => Api.get(`/tasks/${t.id}/attachments`).catch(() => ({ attachments: [] }))))
      .then((results) => {
        const all = [];
        results.forEach((r, i) => {
          (r.attachments || []).forEach((a) => all.push({ ...a, taskTitle: this.tasks[i].title, taskId: this.tasks[i].id }));
        });
        all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        if (!all.length) {
          container.innerHTML = `<div class="card"><div class="state-block"><h3>No files yet</h3><p>Files uploaded to tasks in this project will show up here.</p></div></div>`;
          return;
        }
        container.innerHTML = `<div class="card">${all.map((a) => `
          <div class="attachment-item" style="padding: var(--space-4);">
            <span class="att-icon">📄</span>
            <div class="att-info">
              <a href="/task.html?id=${a.taskId}" class="att-name" style="color:inherit;">${escapeHtml(a.originalName)}</a>
              <span class="att-meta">${window.LoopdCommon.formatFileSize(a.fileSize)} · on "${escapeHtml(a.taskTitle)}" · ${timeAgo(a.createdAt)}</span>
            </div>
            <a class="btn btn-ghost btn-sm" href="${a.downloadUrl}" target="_blank" rel="noopener">Download</a>
          </div>
        `).join("")}</div>`;
      });
  },

  renderPeopleTab(container) {
    const p = this.project;
    container.innerHTML = `<div class="card">${p.members.map((m) => `
      <div class="member-row">
        ${initialsAvatar(m)}
        <div class="member-info">
          <div class="m-name">${escapeHtml(m.name)}</div>
          <div class="m-email">${escapeHtml(m.email)}</div>
        </div>
      </div>
    `).join("") || `<div class="state-block"><h3>No members yet</h3></div>`}</div>`;
  },

  renderActivityTab(container) {
    container.innerHTML = `<div class="card card-padded"><span class="spinner"></span></div>`;
    Api.get(`/dashboard?organizationId=${this.project.organizationId}`).then((res) => {
      const relevant = (res.recentActivity || []).filter((a) => a.projectId === this.project.id);
      if (!relevant.length) {
        container.innerHTML = `<div class="card"><div class="state-block"><h3>No activity yet</h3></div></div>`;
        return;
      }
      container.innerHTML = `<div class="card card-padded">${relevant.map((a) => `
        <div class="activity-item">
          <span class="activity-dot"></span>
          <div><div class="a-text">${escapeHtml(a.message)}</div><div class="a-time">${timeAgo(a.createdAt)}</div></div>
        </div>
      `).join("")}</div>`;
    }).catch(() => {
      container.innerHTML = `<div class="card"><div class="state-block"><h3>Couldn't load activity</h3></div></div>`;
    });
  },
};

window.LoopdProjectDetail = LoopdProjectDetail;

})();
