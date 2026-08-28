# LOOPD — Features

Every feature below is a real, working implementation verified against the running application (see [TESTING.md](TESTING.md)), not a mockup.

## Authentication
- Registration with full name, email, password, confirm password
- Client-side validation (required fields, email format, password length, match) backed by identical server-side validation
- Duplicate email prevention (case-insensitive — emails are lower-cased on save)
- Login with generic invalid-credential messaging (doesn't leak which field was wrong)
- Logout clears the server-side session
- Passwords hashed with Werkzeug; never stored, logged, or returned in plaintext
- Session-based auth via secure cookie — no tokens or credentials in `localStorage`

## Workspaces (Organizations)
- Create workspace (name + optional description)
- Edit workspace name/description (admin/owner)
- Delete workspace (owner only, with a destructive-action confirmation dialog)
- Switch between all workspaces you belong to via the sidebar dropdown
- View member list with roles
- Active workspace persists across page loads (stored in `localStorage`, not used for authorization — every request is still re-checked server-side)

## Role-Based Access Control
Four roles — Owner, Admin, Member, Viewer — enforced server-side on every request via `services/auth_service.py`. See the table in the main [README](../README.md#roles) and the per-endpoint notes in [API.md](API.md). The frontend additionally hides controls a role can't use (e.g. a Viewer never sees an "Edit" button), but this is a convenience — removing it client-side would not grant any actual permission, because the backend independently checks the caller's role on every mutating request.

## Invitations
- Owner/Admin can invite by email + role (only an Owner can invite an Admin)
- Secure random token generated per invitation (`secrets.token_urlsafe`)
- 7-day expiry, checked both on lookup and on accept
- Duplicate active-invitation prevention
- If the invited email already has a LOOPD account, they get an in-app notification immediately
- The invite link (`/invite.html?token=...`) works whether or not the recipient has an account yet:
  - No account → prompted to register (email prefilled, read-only) or log in, then automatically routed back to accept
  - Existing account, matching email → one-click accept
  - Existing account, different email logged in → clear explanation + option to log out and switch accounts
- Revoking an invitation marks it `revoked`; accepting an already-used/expired/revoked invitation returns a clear error

## Dashboard
Every number on the dashboard is computed from the database at request time (`GET /api/dashboard`) — none of it is hardcoded:
- "My Tasks" broken down by To Do / In Progress / Due Today / Completed
- Recent Projects with live progress bars, task counts, due dates
- Upcoming Deadlines sorted soonest-first
- Recent Activity feed (task created/updated/deleted, comments, uploads, members joining, projects created/updated/deleted, workspace created)
- Workspace snapshot (total projects, total tasks, completed tasks, member count)

## Projects
- Full CRUD (name, description, status, priority, start/due date, members)
- Statuses: Planning, Active, On Hold, Completed
- Priorities: Low, Medium, High, Urgent
- Progress is **always derived** from the project's tasks (`completed tasks / total tasks`), recalculated on every read and updated optimistically in the UI the moment a task's status changes on the Kanban board
- Project detail page with Overview / Tasks / Files / People / Activity tabs

## Tasks
- Full CRUD (title, description, status, priority, assignee, due date)
- Statuses: To Do, In Progress, Review, Done
- Priorities: Low, Medium, High, Urgent
- Member role may change a task's status but not its title/description/priority/assignee/due date (those require Admin/Owner) — enforced server-side
- Every meaningful change is logged to the activity feed and, where relevant, notifies the assignee

## Kanban Board
- Four columns matching the task statuses
- Cards show title, priority badge, assignee avatar, due-date/deadline state, comment count, attachment count
- Drag-and-drop between columns (desktop) using the native HTML5 Drag and Drop API
- A dropdown status-select is always present on every card (visible as the primary control on narrow/touch screens, and always functional as a fallback) — status changes never depend solely on drag-and-drop working

## Task Detail Page
- Title, status, priority, due date, assignee, description
- Attachments list with upload/download/delete
- Comments list with add/edit/delete
- Activity history (via the project's Activity tab, filtered to the task's project)
- Edit and Delete actions (role-gated)

## Comments
- Add comment (Member and above)
- Edit own comment inline; Admin/Owner can edit anyone's
- Delete own comment; Admin/Owner can delete anyone's
- "Edited" indicator shown after first edit
- Timestamps shown as relative time ("3m ago") with an absolute date on hover-equivalent (title attribute could be added; currently relative-only by design for a clean look)

## File Attachments
- Upload via button-triggered file picker (any of: pdf, png, jpg, jpeg, webp, gif, doc, docx, xls, xlsx, zip, txt, csv)
- Extension and size validated both client-side (immediate feedback) and server-side (authoritative)
- Max size 15MB
- Files stored under `backend/uploads/<organization_id>/<random-name>.<ext>` — the original filename is never used on disk
- Download preserves the original filename
- Delete permitted for the uploader or Admin/Owner
- A project's Files tab aggregates every attachment across all of that project's tasks

## Notifications
Generated for: workspace invitation received, task assigned, task status/field changed, comment added, file uploaded, new member joined. Notification bell shows an unread-count badge (both a dot on the bell icon and a numeric badge on the "Notifications" sidebar item). Users can mark one as read, mark all as read, or delete a notification. The full notifications page lists all notifications, most recent first.

## Deadlines
Every task with a due date has a computed `deadlineState`: `overdue`, `due_today`, `due_soon` (within 2 days), `upcoming`, or `completed` (if the task is done). Each state is shown with both a color **and** text/icon (⚠/●/○/✓) so status is never communicated by color alone.

## Search
Global search (topbar) queries projects, tasks, and people within the **active workspace only** — verified to never return results from a workspace the user doesn't belong to, even if they're a member of another workspace containing a similarly-named project.

## Filtering & Sorting
- Projects: status, priority, free-text search, sort by newest/due date/priority/name
- Tasks: status, priority, assignee (via "My Tasks"), free-text search, sort by newest/due date/priority

## Profile
- View name, email, avatar initials/color, join date, workspace memberships with role
- Update name and avatar color
- Change password (requires current password, validates new password length)

## Settings (per workspace)
- Edit workspace name/description (Admin/Owner)
- Member list with inline role-change dropdown and remove button (Admin/Owner; an Owner cannot be changed/removed this way)
- Send/revoke invitations (Admin/Owner)
- Danger zone: delete workspace (Owner only), with a confirmation dialog

## UI Components
Reusable, consistently-styled: buttons (primary/secondary/ghost/danger/accent, three sizes), inputs/selects/textareas with validation states, cards, modals, dropdown menus, toasts (success/error/info), avatars (initials, colored, three sizes plus a stacking variant), badges (status/priority/role, always paired with a label, never color-only), progress bars, tabs, empty states, loading spinners, and confirm dialogs for every destructive action.

## UX Details
- Every async action shows a loading state on its trigger (spinner replaces button text) and a toast on completion or failure
- Empty states explain what's missing and offer a next action where relevant, rather than showing a blank screen
- Form validation shows field-level errors inline, not just a generic banner
- No raw Python errors or stack traces are ever shown to the user — all 500s are caught and rewritten to a generic, friendly message
