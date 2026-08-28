(function () {
/**
 * Task detail page: shows full task info, comments, attachments, and
 * activity. Handles editing, status/priority/assignee changes, comment
 * CRUD (with author-only enforcement mirrored from the backend), and
 * file upload/download/delete.
 */
const { escapeHtml, initialsAvatar, timeAgo, formatDateLong, statusBadge, priorityBadge, deadlineText, formatFileSize, showToast, showError, setButtonLoading, qs, qsa, openModal, confirmDialog } = window.LoopdCommon;

const LoopdTaskDetail = {
  task: null,
  currentUserId: null,
  currentUserRole: null,

  async init() {
    const shellData = await LoopdShell.init("tasks");
    if (!shellData) return;
    this.currentUserId = shellData.user.id;

    const params = new URLSearchParams(window.location.search);
    const taskId = params.get("id");
    const pageBody = qs("#page-body");

    if (!taskId) {
      pageBody.innerHTML = `<div class="page-content"><div class="state-block card"><h3>Task not found</h3></div></div>`;
      return;
    }

    pageBody.innerHTML = `<div class="page-content"><div class="state-block" id="td-loading"><span class="spinner spinner-lg"></span></div><div id="td-root" class="hidden"></div></div>`;

    try {
      const res = await Api.get(`/tasks/${taskId}`);
      this.task = res.task;
      const org = LoopdShell.getActiveOrg();
      this.currentUserRole = org ? org.myRole : "viewer";
      // If task belongs to a different org than active, switch silently for correct context.
      if (this.task.organizationId !== LoopdShell.activeOrgId) {
        const owningOrg = LoopdShell.organizations.find((o) => o.id === this.task.organizationId);
        if (owningOrg) this.currentUserRole = owningOrg.myRole;
      }
      await LoopdTasks.loadMembersFor(this.task.organizationId);
      this.render();
      this.loadComments();
      this.loadAttachments();
    } catch (err) {
      qs("#td-loading").innerHTML = `<div class="state-block"><h3>Couldn't load this task</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  },

  canManage() {
    return ["owner", "admin"].includes(this.currentUserRole);
  },
  canEdit() {
    return ["owner", "admin", "member"].includes(this.currentUserRole);
  },

  render() {
    qs("#td-loading").classList.add("hidden");
    const root = qs("#td-root");
    root.classList.remove("hidden");
    const t = this.task;

    root.innerHTML = `
      <div class="mb-4">
        <a href="/project.html?id=${t.projectId}" class="text-small" style="color:var(--color-primary); font-weight:600;">&larr; ${escapeHtml(t.projectName || "Back to project")}</a>
      </div>
      <div class="task-detail-grid">
        <div class="task-detail-main">
          <div class="card card-padded">
            <div class="task-title-row">
              <h1 id="td-title-display">${escapeHtml(t.title)}</h1>
              <div class="dropdown">
                <button class="icon-btn" id="td-menu-btn" aria-label="Task options">
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><circle cx="4" cy="9" r="1.4" fill="currentColor"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><circle cx="14" cy="9" r="1.4" fill="currentColor"/></svg>
                </button>
                <div class="dropdown-menu" id="td-menu">
                  ${this.canEdit() ? `<button class="dropdown-item" id="td-edit-btn">✎ Edit Task</button>` : ""}
                  ${this.canManage() ? `<button class="dropdown-item danger" id="td-delete-btn">🗑 Delete Task</button>` : ""}
                </div>
              </div>
            </div>
            <div class="task-meta-badges">
              ${statusBadge(t.status, "status")}
              ${priorityBadge(t.priority)}
            </div>
            <h3 class="mb-2" style="font-size:0.875rem;">Description</h3>
            <p class="task-desc text-muted">${t.description ? escapeHtml(t.description) : "No description provided."}</p>
          </div>

          <div class="card card-padded">
            <h3 class="mb-4">Attachments</h3>
            <div id="td-attach-list"><span class="spinner"></span></div>
            <div class="mt-4">
              <input type="file" id="td-file-input" class="hidden">
              <button class="btn btn-secondary btn-sm" id="td-attach-btn">📎 Attach File</button>
            </div>
          </div>

          <div class="card card-padded">
            <h3 class="mb-4">Comments</h3>
            <div id="td-comments-list"><span class="spinner"></span></div>
            <div class="comment-composer mt-4">
              ${initialsAvatar({ name: "Me", initials: "•", avatarColor: "#7C5CFF" })}
              <textarea class="input" id="td-comment-input" placeholder="Add a comment…" rows="2"></textarea>
            </div>
            <div class="flex justify-between mt-2">
              <span></span>
              <button class="btn btn-primary btn-sm" id="td-comment-submit">Comment</button>
            </div>
          </div>
        </div>

        <div>
          <div class="card card-padded">
            <div class="task-side-block">
              <span class="task-side-label">Status</span>
              <select class="select" id="td-status-select" ${this.canEdit() ? "" : "disabled"}>
                <option value="todo" ${t.status === "todo" ? "selected" : ""}>To Do</option>
                <option value="in_progress" ${t.status === "in_progress" ? "selected" : ""}>In Progress</option>
                <option value="review" ${t.status === "review" ? "selected" : ""}>Review</option>
                <option value="done" ${t.status === "done" ? "selected" : ""}>Done</option>
              </select>
            </div>
            <div class="task-side-block">
              <span class="task-side-label">Assignee</span>
              <select class="select" id="td-assignee-select" ${this.canManage() ? "" : "disabled"}>
                ${LoopdTasks.assigneeOptionsHtml(t.assigneeId)}
              </select>
            </div>
            <div class="task-side-block">
              <span class="task-side-label">Priority</span>
              <select class="select" id="td-priority-select" ${this.canManage() ? "" : "disabled"}>
                <option value="low" ${t.priority === "low" ? "selected" : ""}>Low</option>
                <option value="medium" ${t.priority === "medium" ? "selected" : ""}>Medium</option>
                <option value="high" ${t.priority === "high" ? "selected" : ""}>High</option>
                <option value="urgent" ${t.priority === "urgent" ? "selected" : ""}>Urgent</option>
              </select>
            </div>
            <div class="task-side-block">
              <span class="task-side-label">Due Date</span>
              <input type="date" class="input" id="td-due-input" value="${t.dueDate || ""}" ${this.canManage() ? "" : "disabled"}>
              <span class="text-small">${deadlineText(t.deadlineState, t.dueDate)}</span>
            </div>
            <div class="task-side-block">
              <span class="task-side-label">Created by</span>
              <span class="task-side-value">${initialsAvatar(t.creator, "avatar-sm")} ${escapeHtml(t.creator ? t.creator.name : "Unknown")}</span>
            </div>
            <div class="task-side-block">
              <span class="task-side-label">Created</span>
              <span class="task-side-value" style="font-weight:400;">${formatDateLong(t.createdAt.split("T")[0])}</span>
            </div>
          </div>
        </div>
      </div>
    `;

    const menuBtn = qs("#td-menu-btn");
    const menu = qs("#td-menu");
    if (menuBtn && menu) window.LoopdCommon.setupDropdown(menuBtn, menu);

    qs("#td-edit-btn")?.addEventListener("click", () => this.openEditModal());
    qs("#td-delete-btn")?.addEventListener("click", () => this.confirmDelete());

    qs("#td-status-select")?.addEventListener("change", (e) => this.updateField({ status: e.target.value }));
    qs("#td-priority-select")?.addEventListener("change", (e) => this.updateField({ priority: e.target.value }));
    qs("#td-assignee-select")?.addEventListener("change", (e) => this.updateField({ assigneeId: e.target.value ? parseInt(e.target.value, 10) : null }));
    qs("#td-due-input")?.addEventListener("change", (e) => this.updateField({ dueDate: e.target.value || null }));

    qs("#td-attach-btn").addEventListener("click", () => qs("#td-file-input").click());
    qs("#td-file-input").addEventListener("change", (e) => this.uploadFile(e.target.files[0]));

    qs("#td-comment-submit").addEventListener("click", () => this.submitComment());
  },

  async updateField(patch) {
    try {
      const res = await Api.put(`/tasks/${this.task.id}`, patch);
      this.task = res.task;
      showToast("Task updated.", "success", 2000);
      // refresh due-date deadline text + badges without full reload
      const t = this.task;
      const titleBlock = qs("#td-title-display")?.closest(".task-detail-main")?.querySelector(".task-meta-badges");
      if (titleBlock) titleBlock.innerHTML = `${statusBadge(t.status, "status")}${priorityBadge(t.priority)}`;
      const dueText = qs("#td-due-input")?.parentElement.querySelector(".text-small");
      if (dueText) dueText.outerHTML = `<span class="text-small">${deadlineText(t.deadlineState, t.dueDate)}</span>`;
    } catch (err) {
      showError(err);
      this.render(); // revert UI to server truth
    }
  },

  openEditModal() {
    const t = this.task;
    const { close } = openModal({
      title: "Edit Task",
      wide: true,
      bodyHtml: `
        <div class="field">
          <label class="field-label" for="te-title">Title</label>
          <input class="input" id="te-title" value="${escapeHtml(t.title)}" maxlength="200">
        </div>
        <div class="field">
          <label class="field-label" for="te-desc">Description</label>
          <textarea class="input" id="te-desc">${escapeHtml(t.description || "")}</textarea>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" id="te-submit">Save Changes</button>`,
      onMount: (el) => {
        el.querySelector("[data-cancel]").addEventListener("click", () => close());
        el.querySelector("#te-submit").addEventListener("click", async () => {
          const title = el.querySelector("#te-title").value.trim();
          if (!title) { showToast("Task title is required.", "error"); return; }
          const btn = el.querySelector("#te-submit");
          setButtonLoading(btn, true, "Saving…");
          try {
            const res = await Api.put(`/tasks/${t.id}`, { title, description: el.querySelector("#te-desc").value.trim() });
            this.task = res.task;
            showToast("Task updated.", "success");
            close();
            this.render();
          } catch (err) {
            showError(err);
            setButtonLoading(btn, false);
          }
        });
      },
    });
  },

  confirmDelete() {
    confirmDialog({
      title: "Delete task?",
      message: `This will permanently delete "${this.task.title}" along with its comments and attachments.`,
      confirmLabel: "Delete Task",
      onConfirm: async () => {
        await Api.del(`/tasks/${this.task.id}`);
        showToast("Task deleted.", "success");
        window.location.href = `/project.html?id=${this.task.projectId}`;
      },
    });
  },

  /* ---------- Comments ---------- */
  async loadComments() {
    try {
      const res = await Api.get(`/tasks/${this.task.id}/comments`);
      this.renderComments(res.comments || []);
    } catch (err) {
      qs("#td-comments-list").innerHTML = `<p class="text-muted text-small">${escapeHtml(err.message)}</p>`;
    }
  },

  renderComments(comments) {
    const list = qs("#td-comments-list");
    if (!comments.length) {
      list.innerHTML = `<p class="text-muted text-small">No comments yet. Be the first to say something.</p>`;
      return;
    }
    list.innerHTML = comments.map((c) => `
      <div class="comment-item" data-id="${c.id}">
        ${initialsAvatar(c.user, "avatar-sm")}
        <div class="comment-body">
          <div class="comment-head">
            <span class="c-name">${escapeHtml(c.user ? c.user.name : "Unknown")}</span>
            <span class="c-time">${timeAgo(c.createdAt)}${c.edited ? " · edited" : ""}</span>
          </div>
          <div class="comment-content" data-content>${escapeHtml(c.content)}</div>
          ${(c.userId === this.currentUserId || this.canManage()) ? `
            <div class="comment-actions">
              <button data-edit>Edit</button>
              <button data-delete>Delete</button>
            </div>
          ` : ""}
        </div>
      </div>
    `).join("");

    qsa(".comment-item[data-id]", list).forEach((item) => {
      const commentId = parseInt(item.dataset.id, 10);
      item.querySelector("[data-edit]")?.addEventListener("click", () => this.editCommentInline(item, commentId));
      item.querySelector("[data-delete]")?.addEventListener("click", () => this.deleteComment(commentId));
    });
  },

  editCommentInline(item, commentId) {
    const contentEl = item.querySelector("[data-content]");
    const originalText = contentEl.textContent;
    contentEl.innerHTML = `
      <textarea class="input" style="min-height:60px;">${escapeHtml(originalText)}</textarea>
      <div class="flex gap-2 mt-2">
        <button class="btn btn-primary btn-sm" data-save>Save</button>
        <button class="btn btn-secondary btn-sm" data-cancel-edit>Cancel</button>
      </div>
    `;
    contentEl.querySelector("[data-cancel-edit]").addEventListener("click", () => this.loadComments());
    contentEl.querySelector("[data-save]").addEventListener("click", async () => {
      const newContent = contentEl.querySelector("textarea").value.trim();
      if (!newContent) return;
      try {
        await Api.put(`/comments/${commentId}`, { content: newContent });
        showToast("Comment updated.", "success", 2000);
        this.loadComments();
      } catch (err) {
        showError(err);
      }
    });
  },

  deleteComment(commentId) {
    confirmDialog({
      title: "Delete comment?",
      message: "This comment will be permanently removed.",
      confirmLabel: "Delete",
      onConfirm: async () => {
        await Api.del(`/comments/${commentId}`);
        showToast("Comment deleted.", "success", 2000);
        this.loadComments();
        this.task.commentCount = Math.max(0, (this.task.commentCount || 1) - 1);
      },
    });
  },

  async submitComment() {
    const input = qs("#td-comment-input");
    const content = input.value.trim();
    if (!content) return;
    const btn = qs("#td-comment-submit");
    setButtonLoading(btn, true);
    try {
      await Api.post(`/tasks/${this.task.id}/comments`, { content });
      input.value = "";
      showToast("Comment added.", "success", 2000);
      this.loadComments();
    } catch (err) {
      showError(err);
    } finally {
      setButtonLoading(btn, false);
    }
  },

  /* ---------- Attachments ---------- */
  async loadAttachments() {
    try {
      const res = await Api.get(`/tasks/${this.task.id}/attachments`);
      this.renderAttachments(res.attachments || []);
    } catch (err) {
      qs("#td-attach-list").innerHTML = `<p class="text-muted text-small">${escapeHtml(err.message)}</p>`;
    }
  },

  renderAttachments(attachments) {
    const list = qs("#td-attach-list");
    if (!attachments.length) {
      list.innerHTML = `<p class="text-muted text-small">No files attached yet.</p>`;
      return;
    }
    list.innerHTML = attachments.map((a) => `
      <div class="attachment-item" data-id="${a.id}">
        <span class="att-icon">📄</span>
        <div class="att-info">
          <span class="att-name">${escapeHtml(a.originalName)}</span>
          <span class="att-meta">${formatFileSize(a.fileSize)} · uploaded by ${escapeHtml(a.uploader ? a.uploader.name : "Unknown")} · ${timeAgo(a.createdAt)}</span>
        </div>
        <a class="btn btn-ghost btn-sm" href="${a.downloadUrl}" target="_blank" rel="noopener">Download</a>
        ${(a.uploadedBy === this.currentUserId || this.canManage()) ? `<button class="btn btn-ghost btn-sm" data-delete-attach>🗑</button>` : ""}
      </div>
    `).join("");

    qsa(".attachment-item[data-id]", list).forEach((item) => {
      item.querySelector("[data-delete-attach]")?.addEventListener("click", () => {
        confirmDialog({
          title: "Delete file?",
          message: "This file will be permanently removed.",
          confirmLabel: "Delete",
          onConfirm: async () => {
            await Api.del(`/files/${item.dataset.id}`);
            showToast("File deleted.", "success", 2000);
            this.loadAttachments();
          },
        });
      });
    });
  },

  async uploadFile(file) {
    if (!file) return;
    const maxSize = 15 * 1024 * 1024;
    if (file.size > maxSize) {
      showToast("File exceeds the maximum allowed size (15MB).", "error");
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    try {
      showToast("Uploading file…", "info", 1500);
      await Api.postForm(`/tasks/${this.task.id}/attachments`, formData);
      showToast("File uploaded.", "success");
      this.loadAttachments();
    } catch (err) {
      showError(err);
    } finally {
      qs("#td-file-input").value = "";
    }
  },
};

window.LoopdTaskDetail = LoopdTaskDetail;

})();
