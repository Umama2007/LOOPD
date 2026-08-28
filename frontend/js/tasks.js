(function () {
/**
 * Tasks: create/edit modal, kanban board renderer (with drag-and-drop +
 * dropdown fallback), and the "My Tasks" list page.
 */
const { escapeHtml, initialsAvatar, priorityBadge, deadlineText, formatDate, showToast, showError, setButtonLoading, debounce, qs, qsa, openModal, confirmDialog } = window.LoopdCommon;

const KANBAN_COLUMNS = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "review", label: "Review" },
  { key: "done", label: "Done" },
];

const LoopdTasks = {
  _members: [],
  _draggedTaskId: null,

  async loadMembersFor(orgId) {
    try {
      const res = await Api.get(`/organizations/${orgId}/members`);
      this._members = res.members || [];
    } catch (err) {
      this._members = [];
    }
  },

  assigneeOptionsHtml(selectedId) {
    let html = `<option value="">Unassigned</option>`;
    html += this._members.map((m) => `<option value="${m.userId}" ${selectedId === m.userId ? "selected" : ""}>${escapeHtml(m.user.name)}</option>`).join("");
    return html;
  },

  openCreateModal(defaultProjectId = null, projectsList = null, onCreated = null) {
    if (!LoopdShell.activeOrgId) {
      showToast("Create a workspace first.", "info");
      return;
    }
    const needsProjectSelect = !defaultProjectId;
    const projectOptionsHtml = () => (projectsList || []).map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join("");

    const buildBody = () => `
      ${needsProjectSelect ? `
        <div class="field">
          <label class="field-label" for="nt-project">Project</label>
          <select class="select" id="nt-project">
            <option value="">Select a project…</option>
            ${projectOptionsHtml()}
          </select>
          <span class="field-error" id="nt-project-error"></span>
        </div>
      ` : ""}
      <div class="field">
        <label class="field-label" for="nt-title">Task title</label>
        <input class="input" id="nt-title" placeholder="e.g. Design onboarding flow" maxlength="200">
        <span class="field-error" id="nt-title-error"></span>
      </div>
      <div class="field">
        <label class="field-label" for="nt-desc">Description</label>
        <textarea class="input" id="nt-desc" placeholder="Add more detail…"></textarea>
      </div>
      <div class="two-col-form">
        <div class="field">
          <label class="field-label" for="nt-priority">Priority</label>
          <select class="select" id="nt-priority">
            <option value="low">Low</option>
            <option value="medium" selected>Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="nt-due">Due date</label>
          <input class="input" type="date" id="nt-due">
        </div>
        <div class="field" style="grid-column: 1 / -1;">
          <label class="field-label" for="nt-assignee">Assignee</label>
          <select class="select" id="nt-assignee">${this.assigneeOptionsHtml(null)}</select>
        </div>
      </div>
    `;

    const { close } = openModal({
      title: "New Task",
      wide: true,
      bodyHtml: buildBody(),
      footerHtml: `<button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" id="nt-submit">Create Task</button>`,
      onMount: (el) => {
        el.querySelector("[data-cancel]").addEventListener("click", () => close());
        el.querySelector("#nt-submit").addEventListener("click", async () => {
          if (needsProjectSelect) el.querySelector("#nt-project").closest(".field").classList.remove("has-error");
          el.querySelector("#nt-title").closest(".field").classList.remove("has-error");

          const title = el.querySelector("#nt-title").value.trim();
          const projectId = needsProjectSelect ? el.querySelector("#nt-project").value : defaultProjectId;

          let hasError = false;
          if (needsProjectSelect && !projectId) {
            el.querySelector("#nt-project-error").textContent = "Please select a project.";
            el.querySelector("#nt-project").closest(".field").classList.add("has-error");
            hasError = true;
          }
          if (!title) {
            el.querySelector("#nt-title-error").textContent = "Task title is required.";
            el.querySelector("#nt-title").closest(".field").classList.add("has-error");
            hasError = true;
          }
          if (hasError) return;

          const btn = el.querySelector("#nt-submit");
          setButtonLoading(btn, true, "Creating…");
          try {
            const assigneeVal = el.querySelector("#nt-assignee").value;
            const res = await Api.post("/tasks", {
              projectId: parseInt(projectId, 10),
              title,
              description: el.querySelector("#nt-desc").value.trim(),
              priority: el.querySelector("#nt-priority").value,
              dueDate: el.querySelector("#nt-due").value || null,
              assigneeId: assigneeVal ? parseInt(assigneeVal, 10) : null,
            });
            showToast("Task created successfully.", "success");
            close();
            if (onCreated) onCreated(res.task);
          } catch (err) {
            showError(err);
            setButtonLoading(btn, false);
          }
        });
      },
    });
  },

  /* ---------------- Kanban board ---------------- */
  renderKanbanBoard(containerEl, tasks, { onStatusChange, onCardClick }) {
    const grouped = {};
    KANBAN_COLUMNS.forEach((c) => { grouped[c.key] = []; });
    tasks.forEach((t) => { if (grouped[t.status]) grouped[t.status].push(t); });

    containerEl.innerHTML = `
      <div class="kanban-board">
        ${KANBAN_COLUMNS.map((col) => `
          <div class="kanban-col" data-status="${col.key}">
            <div class="kanban-col-header">
              <h3>${col.label}</h3>
              <span class="kanban-col-count">${grouped[col.key].length}</span>
            </div>
            <div class="kanban-cards" data-status="${col.key}">
              ${grouped[col.key].map((t) => this.taskCardHtml(t)).join("")}
            </div>
          </div>
        `).join("")}
      </div>
    `;

    // Card click → open detail
    qsa(".kanban-card", containerEl).forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest(".kanban-status-mobile")) return;
        onCardClick(parseInt(card.dataset.id, 10));
      });
    });

    // Mobile status dropdown fallback (always present, works without drag)
    qsa(".kanban-status-mobile select", containerEl).forEach((sel) => {
      sel.addEventListener("click", (e) => e.stopPropagation());
      sel.addEventListener("change", (e) => {
        e.stopPropagation();
        const taskId = parseInt(sel.closest(".kanban-card").dataset.id, 10);
        onStatusChange(taskId, sel.value);
      });
    });

    // Drag and drop (desktop) — dropdown fallback always works regardless
    qsa(".kanban-card", containerEl).forEach((card) => {
      card.setAttribute("draggable", "true");
      card.addEventListener("dragstart", (e) => {
        this._draggedTaskId = parseInt(card.dataset.id, 10);
        card.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
      });
      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
      });
    });

    qsa(".kanban-col", containerEl).forEach((col) => {
      col.addEventListener("dragover", (e) => {
        e.preventDefault();
        col.classList.add("drag-over");
      });
      col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
      col.addEventListener("drop", (e) => {
        e.preventDefault();
        col.classList.remove("drag-over");
        if (this._draggedTaskId) {
          onStatusChange(this._draggedTaskId, col.dataset.status);
          this._draggedTaskId = null;
        }
      });
    });
  },

  taskCardHtml(t) {
    return `
      <div class="kanban-card" data-id="${t.id}">
        <div class="kanban-card-badges">${priorityBadge(t.priority)}</div>
        <div class="kanban-card-title">${escapeHtml(t.title)}</div>
        <div class="kanban-status-mobile">
          <select class="select btn-sm" style="height:30px; font-size:0.75rem;">
            ${KANBAN_COLUMNS.map((c) => `<option value="${c.key}" ${c.key === t.status ? "selected" : ""}>${c.label}</option>`).join("")}
          </select>
        </div>
        <div class="kanban-card-footer">
          <div class="kanban-card-meta">
            ${t.dueDate ? `<span>${deadlineText(t.deadlineState, t.dueDate)}</span>` : ""}
            ${t.commentCount ? `<span>💬 ${t.commentCount}</span>` : ""}
            ${t.attachmentCount ? `<span>📎 ${t.attachmentCount}</span>` : ""}
          </div>
          ${t.assignee ? initialsAvatar(t.assignee, "avatar-sm") : ""}
        </div>
      </div>
    `;
  },

  confirmDelete(task, onDeleted) {
    confirmDialog({
      title: "Delete task?",
      message: `This will permanently delete "${task.title}" along with its comments and attachments.`,
      confirmLabel: "Delete Task",
      onConfirm: async () => {
        await Api.del(`/tasks/${task.id}`);
        showToast("Task deleted.", "success");
        if (onDeleted) onDeleted();
      },
    });
  },

  /* ---------------- "My Tasks" page ---------------- */
  async initMyTasksPage() {
    const shellData = await LoopdShell.init("tasks");
    if (!shellData) return;
    const pageBody = qs("#page-body");

    if (!LoopdShell.activeOrgId) {
      pageBody.innerHTML = `<div class="page-content"><div class="state-block card"><h3>No workspace yet</h3><p>Create a workspace to start adding tasks.</p></div></div>`;
      return;
    }

    pageBody.innerHTML = `
      <div class="page-content">
        <div class="page-header">
          <div><h1>My Tasks</h1><p class="text-muted">Everything assigned to you across ${escapeHtml(LoopdShell.getActiveOrg()?.name || "")}.</p></div>
          <div class="page-header-actions">
            <button class="btn btn-primary" id="mt-new-task-btn">+ New Task</button>
          </div>
        </div>
        <div class="filter-bar">
          <select class="select" id="mt-status-filter">
            <option value="all">All statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="review">Review</option>
            <option value="done">Done</option>
          </select>
          <select class="select" id="mt-priority-filter">
            <option value="all">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <select class="select" id="mt-sort">
            <option value="created_desc">Newest first</option>
            <option value="due_date">Due date</option>
            <option value="priority">Priority</option>
          </select>
        </div>
        <div id="mt-loading" class="state-block"><span class="spinner spinner-lg"></span></div>
        <div class="card hidden" id="mt-list"></div>
      </div>
    `;

    let projects = [];
    try {
      const pr = await Api.get(`/projects?organizationId=${LoopdShell.activeOrgId}`);
      projects = pr.projects || [];
    } catch (e) { /* ignore */ }
    await this.loadMembersFor(LoopdShell.activeOrgId);

    qs("#mt-new-task-btn").addEventListener("click", () => {
      this.openCreateModal(null, projects, () => this.loadMyTasks());
    });

    const reload = debounce(() => this.loadMyTasks(), 200);
    qs("#mt-status-filter").addEventListener("change", reload);
    qs("#mt-priority-filter").addEventListener("change", reload);
    qs("#mt-sort").addEventListener("change", reload);

    this.loadMyTasks();
  },

  async loadMyTasks() {
    const loading = qs("#mt-loading");
    const list = qs("#mt-list");
    loading.classList.remove("hidden");
    list.classList.add("hidden");

    const status = qs("#mt-status-filter")?.value || "all";
    const priority = qs("#mt-priority-filter")?.value || "all";
    const sort = qs("#mt-sort")?.value || "created_desc";
    const params = new URLSearchParams({ organizationId: LoopdShell.activeOrgId, mine: "true", status, priority, sort });

    try {
      const res = await Api.get(`/tasks?${params.toString()}`);
      const tasks = res.tasks || [];
      loading.classList.add("hidden");
      list.classList.remove("hidden");
      if (!tasks.length) {
        list.innerHTML = `<div class="state-block"><h3>No tasks found</h3><p>Nothing matches these filters right now.</p></div>`;
        return;
      }
      list.innerHTML = tasks.map((t) => `
        <div class="task-list-row" data-id="${t.id}" style="cursor:pointer;">
          <span class="t-title">${escapeHtml(t.title)}</span>
          <span class="text-small text-muted">${escapeHtml(t.projectName || "")}</span>
          ${priorityBadge(t.priority)}
          ${window.LoopdCommon.statusBadge(t.status, "status")}
          <span class="text-small">${deadlineText(t.deadlineState, t.dueDate)}</span>
        </div>
      `).join("");
      qsa(".task-list-row[data-id]", list).forEach((row) => {
        row.addEventListener("click", () => { window.location.href = `/task.html?id=${row.dataset.id}`; });
      });
    } catch (err) {
      loading.innerHTML = `<p class="text-muted">${escapeHtml(err.message)}</p>`;
    }
  },
};

window.LoopdTasks = LoopdTasks;

})();
