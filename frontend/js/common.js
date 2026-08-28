/**
 * LOOPD common utilities: toasts, modals, confirm dialogs, formatting
 * helpers, and small DOM helpers shared by every page script.
 */
(function () {

/* ---------------- Toasts ---------------- */
function ensureToastRegion() {
  let region = document.querySelector(".toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.appendChild(region);
  }
  return region;
}

const ICONS = {
  success: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M16.7 5.3L8.3 13.7 4 9.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  error: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M10 6v5M10 14h.01M2.5 10a7.5 7.5 0 1 1 15 0 7.5 7.5 0 0 1-15 0z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M10 9v5M10 6.5h.01M2.5 10a7.5 7.5 0 1 1 15 0 7.5 7.5 0 0 1-15 0z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function showToast(message, type = "info", duration = 4000) {
  const region = ensureToastRegion();
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${ICONS[type] || ICONS.info}</span><span>${escapeHtml(message)}</span>`;
  region.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = "opacity 180ms ease, transform 180ms ease";
    toast.style.opacity = "0";
    toast.style.transform = "translateY(6px)";
    setTimeout(() => toast.remove(), 200);
  }, duration);
}

function showError(err) {
  const message = err && err.message ? err.message : "Something went wrong. Please try again.";
  showToast(message, "error");
}

/* ---------------- Modal ---------------- */
function openModal({ title, bodyHtml, footerHtml, wide = false, onMount }) {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title-${Date.now()}">
      <div class="modal-header">
        <h2 style="font: var(--text-h3)">${escapeHtml(title)}</h2>
        <button class="modal-close" aria-label="Close dialog">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ""}
    </div>
  `;
  document.body.appendChild(backdrop);
  document.body.style.overflow = "hidden";

  const close = () => {
    backdrop.remove();
    document.body.style.overflow = "";
  };

  backdrop.querySelector(".modal-close").addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener("keydown", function escHandler(e) {
    if (e.key === "Escape") {
      close();
      document.removeEventListener("keydown", escHandler);
    }
  });

  if (onMount) onMount(backdrop, close);
  return { close, el: backdrop };
}

function confirmDialog({ title, message, confirmLabel = "Confirm", danger = true, onConfirm }) {
  const { close } = openModal({
    title,
    bodyHtml: `
      <div class="confirm-icon">
        <svg width="22" height="22" viewBox="0 0 20 20" fill="none"><path d="M10 6v5M10 14h.01M8.6 2.9L1.6 15a1.5 1.5 0 001.3 2.2h14.2a1.5 1.5 0 001.3-2.2L11.4 2.9a1.5 1.5 0 00-2.8 0z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <p>${escapeHtml(message)}</p>
    `,
    footerHtml: `
      <button class="btn btn-secondary" data-cancel>Cancel</button>
      <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm>${escapeHtml(confirmLabel)}</button>
    `,
    onMount: (el) => {
      el.querySelector("[data-cancel]").addEventListener("click", () => close());
      el.querySelector("[data-confirm]").addEventListener("click", async () => {
        const btn = el.querySelector("[data-confirm]");
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner"></span>`;
        try {
          await onConfirm();
          close();
        } catch (err) {
          showError(err);
          btn.disabled = false;
          btn.textContent = confirmLabel;
        }
      });
    },
  });
}

/* ---------------- Dropdown ---------------- */
function setupDropdown(triggerEl, menuEl) {
  const toggle = (e) => {
    e.stopPropagation();
    const isOpen = menuEl.classList.contains("open");
    document.querySelectorAll(".dropdown-menu.open, .workspace-menu.open").forEach((m) => m.classList.remove("open"));
    if (!isOpen) menuEl.classList.add("open");
  };
  triggerEl.addEventListener("click", toggle);
  document.addEventListener("click", (e) => {
    if (!menuEl.contains(e.target) && e.target !== triggerEl) {
      menuEl.classList.remove("open");
    }
  });
}

/* ---------------- Formatting helpers ---------------- */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function initialsAvatar(user, sizeClass = "") {
  if (!user) {
    return `<span class="avatar ${sizeClass}" style="background:#D6D3D1">?</span>`;
  }
  return `<span class="avatar ${sizeClass}" style="background:${user.avatarColor || "#7C5CFF"}" title="${escapeHtml(user.name)}">${escapeHtml(user.initials || "?")}</span>`;
}

function timeAgo(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString + (isoString.endsWith("Z") ? "" : "Z"));
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDateLong(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const STATUS_LABELS = {
  todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done",
  planning: "Planning", active: "Active", on_hold: "On Hold", completed: "Completed",
};
const PRIORITY_LABELS = { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" };
const DEADLINE_LABELS = {
  overdue: "Overdue", due_today: "Due today", due_soon: "Due soon",
  upcoming: "Upcoming", completed: "Completed", none: "No due date",
};
const DEADLINE_ICONS = {
  overdue: "⚠", due_today: "●", due_soon: "●", upcoming: "○", completed: "✓", none: "",
};

function statusBadge(status, kind = "status") {
  const label = STATUS_LABELS[status] || status;
  return `<span class="badge badge-${kind}-${status}"><span class="badge-dot"></span>${escapeHtml(label)}</span>`;
}
function priorityBadge(priority) {
  const label = PRIORITY_LABELS[priority] || priority;
  return `<span class="badge badge-priority-${priority}"><span class="badge-dot"></span>${escapeHtml(label)}</span>`;
}
function roleBadge(role) {
  const label = role.charAt(0).toUpperCase() + role.slice(1);
  return `<span class="badge badge-role-${role}">${escapeHtml(label)}</span>`;
}
function deadlineText(state, dueDateStr) {
  const label = DEADLINE_LABELS[state] || state;
  const icon = DEADLINE_ICONS[state] || "";
  const dateSuffix = dueDateStr ? ` · ${formatDate(dueDateStr)}` : "";
  return `<span class="deadline-${state}">${icon} ${escapeHtml(label)}${dateSuffix}</span>`;
}

/* ---------------- Small DOM helpers ---------------- */
function qs(sel, root = document) { return root.querySelector(sel); }
function qsa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function setButtonLoading(btn, loading, loadingText = "") {
  if (loading) {
    btn.dataset.originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${loadingText ? ` ${escapeHtml(loadingText)}` : ""}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.originalHtml) btn.innerHTML = btn.dataset.originalHtml;
  }
}

function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

window.LoopdCommon = {
  showToast, showError, openModal, confirmDialog, setupDropdown,
  escapeHtml, initialsAvatar, timeAgo, formatDate, formatDateLong, formatFileSize,
  statusBadge, priorityBadge, roleBadge, deadlineText,
  qs, qsa, setButtonLoading, debounce,
  STATUS_LABELS, PRIORITY_LABELS,
};

})();
