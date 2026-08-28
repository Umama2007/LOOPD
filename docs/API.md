# LOOPD — API Reference

All endpoints are prefixed with `/api`. Requests and responses are JSON unless noted (file upload/download uses `multipart/form-data` and binary responses respectively). Every response follows the shape:

```json
{ "success": true, "...": "..." }
```
or on failure:
```json
{ "success": false, "message": "Human-readable error message." }
```

Authentication is via a server-side session cookie (set automatically on login/register). All endpoints except registration, login, and public invitation lookup require an active session; unauthenticated requests receive `401`. Endpoints scoped to a workspace additionally require membership (`403` if not a member) and sometimes a minimum role (`403` if role is insufficient).

---

## Auth — `/api/auth`

### `POST /api/auth/register`
Body: `{ "name", "email", "password", "confirmPassword" }`
Creates a user, hashes the password, logs them in (sets session cookie). `409` if the email is already registered.

### `POST /api/auth/login`
Body: `{ "email", "password" }`
`401` on invalid credentials (generic message, does not reveal whether the email exists).

### `POST /api/auth/logout`
Clears the session.

### `GET /api/auth/me`
Returns the current user, or `401` if not logged in.

---

## Users — `/api/users`

### `GET /api/users/me/profile`
Returns the current user plus their workspace memberships (with role and organization info).

### `PUT /api/users/me`
Body: `{ "name"?, "avatarColor"? }` — updates profile fields.

### `PUT /api/users/me/password`
Body: `{ "currentPassword", "newPassword" }` — `401` if current password is wrong; new password must be 8+ characters.

---

## Organizations — `/api/organizations`

### `GET /api/organizations`
Lists all workspaces the current user belongs to, with `myRole` and `memberCount`.

### `POST /api/organizations`
Body: `{ "name", "description"? }` — creates a workspace; caller becomes `owner`.

### `GET /api/organizations/<org_id>`
Requires membership (any role).

### `PUT /api/organizations/<org_id>`
Body: `{ "name"?, "description"? }` — requires `admin` or `owner`.

### `DELETE /api/organizations/<org_id>`
Requires `owner`. Cascades to delete all projects, tasks, comments, attachments, and notifications in that workspace.

### `GET /api/organizations/<org_id>/members`
Requires membership. Returns all memberships with embedded user info.

### `PUT /api/organizations/<org_id>/members/<member_id>`
Body: `{ "role" }` (`owner`/`admin`/`member`/`viewer`). Requires `admin` or `owner`. Setting role to `owner` transfers ownership and demotes the previous owner to `admin`; only the current owner can do this. Owners cannot be demoted via this endpoint.

### `DELETE /api/organizations/<org_id>/members/<member_id>`
Requires `admin` or `owner`. The owner cannot be removed. A member cannot remove someone with an equal or higher role than themselves (unless they're the owner).

### `GET /api/organizations/<org_id>/invitations`
Requires `admin` or `owner`. Lists all invitations sent for this workspace.

### `POST /api/organizations/<org_id>/invite`
Body: `{ "email", "role" }` (`admin`/`member`/`viewer`). Requires `admin` or `owner`; only an `owner` can invite an `admin`. `409` if the person is already a member or already has an active invitation.

### `DELETE /api/organizations/<org_id>/invitations/<invite_id>`
Requires `admin` or `owner`. Marks the invitation as revoked.

### `GET /api/organizations/invitations/<token>`
**Public** (no auth required) — used by the invite-landing page to display invitation details before the person logs in.

### `POST /api/organizations/invitations/<token>/accept`
Requires login. The logged-in user's email must match the invitation's email exactly. `409` if the invitation isn't pending, is expired, or the user is already a member.

---

## Projects — `/api/projects`

### `GET /api/projects?organizationId=<id>&status=&priority=&q=&sort=`
Requires membership in the given organization. Filters: `status` (`planning`/`active`/`on_hold`/`completed`/`all`), `priority` (`low`/`medium`/`high`/`urgent`/`all`), `q` (name search), `sort` (`created_desc`/`due_date`/`priority`/`name`).

### `POST /api/projects`
Body: `{ "organizationId", "name", "description"?, "status"?, "priority"?, "startDate"?, "dueDate"?, "memberIds"? }`. Requires `admin` or `owner`.

### `GET /api/projects/<project_id>`
Requires membership in the project's organization.

### `PUT /api/projects/<project_id>`
Body: any subset of the create fields. Requires `admin` or `owner`.

### `DELETE /api/projects/<project_id>`
Requires `admin` or `owner`. Cascades to delete its tasks, comments, and attachments.

### `GET /api/projects/<project_id>/tasks`
Requires membership. Returns all tasks belonging to the project.

---

## Tasks — `/api/tasks`

### `GET /api/tasks?organizationId=&projectId=&status=&priority=&assigneeId=&mine=&q=&sort=`
Either `organizationId` or `projectId` is required (a `projectId` implies its organization). `mine=true` filters to tasks assigned to the caller. `sort` supports `created_desc`/`due_date`/`priority`.

### `POST /api/tasks`
Body: `{ "projectId", "title", "description"?, "status"?, "priority"?, "assigneeId"?, "dueDate"? }`. Requires at least `member` role (not `viewer`). Notifies the assignee if one is set.

### `GET /api/tasks/<task_id>`
Requires membership in the task's organization.

### `PUT /api/tasks/<task_id>`
Body: any subset of task fields. Requires at least `member`; title/description/priority/due date/assignee changes require `admin` or `owner` — a `member` may only change `status`. Logs an activity entry and notifies the assignee for meaningful changes.

### `DELETE /api/tasks/<task_id>`
Requires `admin` or `owner`.

---

## Comments — `/api`

### `GET /api/tasks/<task_id>/comments`
Requires membership.

### `POST /api/tasks/<task_id>/comments`
Body: `{ "content" }` (max 5000 chars). Requires at least `member`. Notifies the task's assignee and creator (if different from the commenter).

### `PUT /api/comments/<comment_id>`
Body: `{ "content" }`. Only the comment's author may edit it, unless the caller is `admin`/`owner`.

### `DELETE /api/comments/<comment_id>`
Same authorization as edit.

---

## Files — `/api`

### `POST /api/tasks/<task_id>/attachments`
`multipart/form-data` with a `file` field. Requires at least `member`. Validates extension (`pdf, png, jpg, jpeg, webp, gif, doc, docx, xls, xlsx, zip, txt, csv`) and size (max 15MB); `422` on invalid file.

### `GET /api/tasks/<task_id>/attachments`
Requires membership.

### `GET /api/files/<attachment_id>/download`
Requires membership in the attachment's organization. Streams the file with its original filename.

### `DELETE /api/files/<attachment_id>`
Only the uploader or an `admin`/`owner` may delete.

---

## Notifications — `/api/notifications`

### `GET /api/notifications?unread=true`
Returns the current user's notifications (most recent 100) and `unreadCount`.

### `PUT /api/notifications/<id>/read`
Marks one notification read.

### `PUT /api/notifications/read-all`
Marks all of the current user's notifications read.

### `DELETE /api/notifications/<id>`
Deletes one notification.

---

## Dashboard & Search — `/api`

### `GET /api/dashboard?organizationId=<id>`
Requires membership. Returns, all computed live from the database:
- `myTasks`: counts of the caller's tasks by `todo`/`inProgress`/`dueToday`/`completed`
- `recentProjects`: up to 6, most recently updated
- `upcomingDeadlines`: up to 8 incomplete tasks with a due date in the last 30 days, soonest first
- `recentActivity`: up to 15 most recent activity-log entries
- `stats`: total projects, total tasks, completed tasks, total members

### `GET /api/search?organizationId=<id>&q=<query>`
Requires membership. Searches projects (by name), tasks (by title), and people (by name/email among workspace members) — all scoped strictly to the given organization; never returns results from a workspace the caller doesn't belong to.

---

## HTTP Status Codes Used

| Code | Meaning |
|---|---|
| 200 | Success |
| 201 | Resource created |
| 400 | Bad request / validation error |
| 401 | Not authenticated |
| 403 | Authenticated but not authorized (not a member, or insufficient role) |
| 404 | Resource not found |
| 409 | Conflict (duplicate email, already a member, active invitation exists, etc.) |
| 413 | Uploaded file too large |
| 422 | Uploaded file invalid (bad extension, empty, etc.) |
| 500 | Unexpected server error (message is generic; details are logged server-side, never sent to the client) |
