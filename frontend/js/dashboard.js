(function () {
/**
 * Dashboard page — pulls live stats, recent projects, deadlines and
 * activity from the API. Nothing here is hardcoded.
 */
const { escapeHtml, initialsAvatar, timeAgo, formatDate, statusBadge, priorityBadge, deadlineText, showError, qs } = window.LoopdCommon;

async function initDashboardPage() {
  const shellData = await LoopdShell.init("home");
  if (!shellData) return;

  const pageBody = qs("#page-body");

  if (!LoopdShell.activeOrgId) {
    pageBody.innerHTML = `
      <div class="page-content">
        <div class="state-block card" style="margin-top: var(--space-8);">
          <div class="state-icon">
            <svg width="24" height="24" viewBox="0 0 20 20" fill="none"><path d="M4 5a1 1 0 011-1h4l2 2h5a1 1 0 011 1v8a1 1 0 01-1 1H5a1 1 0 01-1-1V5z" stroke="currentColor" stroke-width="1.6"/></svg>
          </div>
          <h3>No workspace yet</h3>
          <p>Create your first workspace to start organizing projects and tasks.</p>
          <button class="btn btn-primary" id="empty-create-ws-btn">Create a workspace</button>
        </div>
      </div>
    `;
    qs("#empty-create-ws-btn").addEventListener("click", () => LoopdShell.openCreateWorkspaceModal());
    return;
  }

  pageBody.innerHTML = `
    <div class="page-content">
      <div class="page-header">
        <div>
          <h1>Good things in progress.</h1>
          <p class="text-muted">Here's what's happening in ${escapeHtml(LoopdShell.getActiveOrg()?.name || "your workspace")}.</p>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-primary" id="dash-new-project-btn">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            New Project
          </button>
        </div>
      </div>

      <div id="dash-loading" class="state-block"><span class="spinner spinner-lg"></span></div>
      <div id="dash-content" class="hidden"></div>
    </div>
  `;

  qs("#dash-new-project-btn").addEventListener("click", () => {
    if (window.LoopdProjects) window.LoopdProjects.openCreateModal();
  });

  try {
    const data = await Api.get(`/dashboard?organizationId=${LoopdShell.activeOrgId}`);
    renderDashboard(data);
  } catch (err) {
    qs("#dash-loading").innerHTML = `<p class="text-muted">Couldn't load your dashboard. ${escapeHtml(err.message)}</p>`;
  }
}

function renderDashboard(data) {
  qs("#dash-loading").classList.add("hidden");
  const content = qs("#dash-content");
  content.classList.remove("hidden");

  const { myTasks, recentProjects, upcomingDeadlines, recentActivity, stats } = data;

  content.innerHTML = `
    <div class="stat-row">
      <div class="card stat-card">
        <div class="stat-label"><span class="stat-icon" style="background:#F3F4F6;color:#4B5563;">📋</span> To Do</div>
        <div class="stat-value">${myTasks.todo}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label"><span class="stat-icon" style="background:var(--color-info-bg);color:var(--color-info);">⏱</span> In Progress</div>
        <div class="stat-value">${myTasks.inProgress}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label"><span class="stat-icon" style="background:var(--color-warning-bg);color:var(--color-warning);">📅</span> Due Today</div>
        <div class="stat-value">${myTasks.dueToday}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label"><span class="stat-icon" style="background:var(--color-success-bg);color:var(--color-success);">✓</span> Completed</div>
        <div class="stat-value">${myTasks.completed}</div>
      </div>
    </div>

    <div class="dash-grid">
      <div>
        <div class="card section-card">
          <div class="section-card-header">
            <h2>Recent Projects</h2>
            <a href="/workspace.html" class="text-small" style="color: var(--color-primary); font-weight: 600;">View all</a>
          </div>
          ${recentProjects.length ? recentProjects.map(renderProjectRow).join("") : emptyRow("No projects yet. Create your first one!")}
        </div>

        <div class="card section-card">
          <div class="section-card-header"><h2>Recent Activity</h2></div>
          ${recentActivity.length ? recentActivity.map(renderActivityItem).join("") : emptyRow("No activity yet.")}
        </div>
      </div>

      <div>
        <div class="card section-card">
          <div class="section-card-header"><h2>Upcoming Deadlines</h2></div>
          ${upcomingDeadlines.length ? upcomingDeadlines.map(renderDeadlineRow).join("") : emptyRow("Nothing due soon. Nice.")}
        </div>

        <div class="card card-padded">
          <div class="flex justify-between items-center mb-2">
            <span class="text-caption">Workspace snapshot</span>
          </div>
          <div class="flex flex-col gap-2 text-small">
            <div class="flex justify-between"><span class="text-muted">Total projects</span><strong>${stats.totalProjects}</strong></div>
            <div class="flex justify-between"><span class="text-muted">Total tasks</span><strong>${stats.totalTasks}</strong></div>
            <div class="flex justify-between"><span class="text-muted">Completed tasks</span><strong>${stats.completedTasks}</strong></div>
            <div class="flex justify-between"><span class="text-muted">Team members</span><strong>${stats.totalMembers}</strong></div>
          </div>
        </div>
      </div>
    </div>
  `;

  window.LoopdCommon.qsa(".project-row[data-id]", content).forEach((row) => {
    row.addEventListener("click", () => { window.location.href = `/project.html?id=${row.dataset.id}`; });
  });
  window.LoopdCommon.qsa(".deadline-row[data-id]", content).forEach((row) => {
    row.addEventListener("click", () => { window.location.href = `/task.html?id=${row.dataset.id}`; });
  });
}

function emptyRow(text) {
  return `<p class="text-muted text-small" style="padding: var(--space-4) 0;">${escapeHtml(text)}</p>`;
}

function renderProjectRow(p) {
  return `
    <div class="project-row card-interactive" data-id="${p.id}" style="cursor:pointer;">
      <div class="project-row-main">
        <span class="p-name">${escapeHtml(p.name)}</span>
        <div class="project-row-meta">
          ${statusBadge(p.status, "status")}
          <span>${p.taskCount} task${p.taskCount === 1 ? "" : "s"}</span>
          ${p.dueDate ? `<span>Due ${formatDate(p.dueDate)}</span>` : ""}
        </div>
      </div>
      <div class="project-row-progress">
        <div class="progress"><div class="progress-fill" style="width:${p.progress}%"></div></div>
        <span class="text-caption">${p.progress}% complete</span>
      </div>
    </div>
  `;
}

function renderDeadlineRow(t) {
  return `
    <div class="deadline-row card-interactive" data-id="${t.id}" style="cursor:pointer;">
      <div>
        <span class="d-title">${escapeHtml(t.title)}</span>
        <span class="d-project">${escapeHtml(t.projectName || "")}</span>
      </div>
      <div class="deadline-row-right">
        ${deadlineText(t.deadlineState, t.dueDate)}
      </div>
    </div>
  `;
}

const ACTIVITY_ICONS = {
  task_created: "✓", task_updated: "✎", task_deleted: "🗑",
  comment_added: "💬", file_uploaded: "📎", member_joined: "👋",
  member_invited: "✉", project_created: "📁", project_updated: "✎",
  project_deleted: "🗑", workspace_created: "🏢",
};

function renderActivityItem(a) {
  return `
    <div class="activity-item">
      <span class="activity-dot"></span>
      <div>
        <div class="a-text">${escapeHtml(a.message)}</div>
        <div class="a-time">${timeAgo(a.createdAt)}</div>
      </div>
    </div>
  `;
}

window.LoopdDashboard = { initDashboardPage };

})();
