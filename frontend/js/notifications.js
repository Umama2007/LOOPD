(function () {
/**
 * Notifications page: full list, mark-as-read, mark-all-read, delete.
 */
const { escapeHtml, timeAgo, showToast, showError, qs, qsa } = window.LoopdCommon;

const NOTIF_ICONS = {
  invitation: "✉", task_assigned: "✓", task_status_changed: "↻",
  comment_added: "💬", file_uploaded: "📎", member_joined: "👋",
  project_updated: "📁",
};

const LoopdNotifications = {
  async init() {
    const shellData = await LoopdShell.init("notifications");
    if (!shellData) return;

    const pageBody = qs("#page-body");
    pageBody.innerHTML = `
      <div class="page-content">
        <div class="page-header">
          <div><h1>Notifications</h1><p class="text-muted">Stay on top of what's happening.</p></div>
          <div class="page-header-actions">
            <button class="btn btn-secondary" id="mark-all-read-btn">Mark all as read</button>
          </div>
        </div>
        <div id="notif-loading" class="state-block"><span class="spinner spinner-lg"></span></div>
        <div class="card hidden" id="notif-list"></div>
      </div>
    `;

    qs("#mark-all-read-btn").addEventListener("click", async () => {
      try {
        await Api.put("/notifications/read-all");
        showToast("All notifications marked as read.", "success");
        this.load();
        LoopdShell.refreshNotificationCount();
      } catch (err) {
        showError(err);
      }
    });

    this.load();
  },

  async load() {
    const loading = qs("#notif-loading");
    const list = qs("#notif-list");
    loading.classList.remove("hidden");
    list.classList.add("hidden");
    try {
      const res = await Api.get("/notifications");
      loading.classList.add("hidden");
      list.classList.remove("hidden");
      const notifications = res.notifications || [];
      if (!notifications.length) {
        list.classList.add("hidden");
        loading.classList.remove("hidden");
        loading.innerHTML = `
          <div class="state-icon"><svg width="24" height="24" viewBox="0 0 20 20" fill="none"><path d="M10 3a5 5 0 00-5 5v3l-1.5 3h13L15 11V8a5 5 0 00-5-5z" stroke="currentColor" stroke-width="1.6"/></svg></div>
          <h3>You're all caught up</h3>
          <p>New activity in your workspace will show up here.</p>
        `;
        return;
      }
      list.innerHTML = notifications.map((n) => `
        <div class="notif-item ${n.isRead ? "" : "unread"}" data-id="${n.id}">
          <span class="n-icon">${NOTIF_ICONS[n.type] || "🔔"}</span>
          <div style="flex:1;">
            <div class="n-title">${escapeHtml(n.title)}</div>
            <div class="n-msg">${escapeHtml(n.message)}</div>
            <span class="n-time">${timeAgo(n.createdAt)}</span>
          </div>
          <div class="notif-actions">
            ${!n.isRead ? `<button class="btn btn-ghost btn-sm" data-mark-read title="Mark as read">✓</button>` : ""}
            <button class="btn btn-ghost btn-sm" data-delete title="Delete">🗑</button>
          </div>
        </div>
      `).join("");

      qsa(".notif-item[data-id]", list).forEach((item) => {
        const id = parseInt(item.dataset.id, 10);
        item.querySelector("[data-mark-read]")?.addEventListener("click", async (e) => {
          e.stopPropagation();
          await Api.put(`/notifications/${id}/read`);
          this.load();
          LoopdShell.refreshNotificationCount();
        });
        item.querySelector("[data-delete]")?.addEventListener("click", async (e) => {
          e.stopPropagation();
          await Api.del(`/notifications/${id}`);
          showToast("Notification deleted.", "success", 1500);
          this.load();
          LoopdShell.refreshNotificationCount();
        });
      });
    } catch (err) {
      loading.innerHTML = `<p class="text-muted">${escapeHtml(err.message)}</p>`;
    }
  },
};

window.LoopdNotifications = LoopdNotifications;

})();
