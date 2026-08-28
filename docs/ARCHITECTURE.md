# LOOPD — Architecture

## Overview

LOOPD is a classic three-tier web application, deliberately kept simple:

```
┌─────────────────────┐      HTTP (fetch, JSON)      ┌──────────────────────┐
│      Frontend        │ ───────────────────────────▶ │    Flask API          │
│  (HTML/CSS/vanilla    │ ◀─────────────────────────── │  (routes/*.py)        │
│   JS, served by       │                              │                       │
│   Flask as static      │                             ▼                       │
│   files)                │                    ┌────────────────┐             │
└─────────────────────┘                       │   Services      │             │
                                                │ (services/*.py) │             │
                                                └────────────────┘             │
                                                        │                       │
                                                        ▼                       │
                                                ┌────────────────┐             │
                                                │  SQLAlchemy      │            │
                                                │  Models          │◀───────────┘
                                                │ (models/*.py)    │
                                                └────────────────┘
                                                        │
                                                        ▼
                                                ┌────────────────┐
                                                │  SQLite          │
                                                │ backend/data/    │
                                                │   loopd.db       │
                                                └────────────────┘
```

There is no separate frontend build process, no bundler, and no frontend framework. Flask serves the static HTML/CSS/JS files directly (see `app.py`'s `frontend_files` route) and also exposes the JSON API under `/api/*` from the same process, so the whole application runs as a single command on a single port.

## Request Flow

1. The browser loads an HTML page (e.g. `dashboard.html`), which pulls in shared CSS and a small set of page-specific JS files.
2. Page JS calls `LoopdShell.init(...)` (see `js/shell.js`), which calls `GET /api/auth/me` to confirm the session is valid, then `GET /api/organizations` to populate the workspace switcher.
3. Each page's own script (`dashboard.js`, `projects.js`, `tasks.js`, etc.) then calls the relevant endpoints via the shared `Api` client (`js/api.js`), which wraps `fetch()` with `credentials: "include"` so the session cookie is always sent, and normalizes error handling into a consistent `{success, message}` shape.
4. Flask routes in `routes/*.py` are grouped into blueprints, one per resource (auth, users, organizations, projects, tasks, comments, files, notifications, dashboard).
5. Every route that touches organization-scoped data first resolves the current user from the session (`services/auth_service.get_current_user`), then checks their `Membership` row for the relevant organization and role before doing anything else. This authorization check lives in the backend, not the frontend — the frontend only hides buttons a role shouldn't see as a UX nicety.
6. Routes talk to the database exclusively through SQLAlchemy models (`models/*.py`); there is no raw SQL anywhere in the application.
7. Side effects like creating a notification or logging an activity entry are handled by small, focused helper modules in `services/` (`notification_service.py`, `file_service.py`) rather than being inlined into every route, so the same "notify assignee" or "log activity" logic isn't duplicated across a dozen endpoints.

## Why This Structure

- **`routes/`** — one Flask blueprint per REST resource. Each file is responsible only for parsing the request, checking permissions, calling into models/services, and shaping the JSON response. Business logic that's reused across routes (auth checks, file validation, notification creation) is factored out into `services/` rather than copy-pasted.
- **`models/`** — one file per database table, using Flask-SQLAlchemy. `models/__init__.py` holds the single shared `db` instance and imports every model so `db.create_all()` can find them all at startup.
- **`services/`** — cross-cutting concerns that don't belong to a single resource: `auth_service.py` (session lookup, login-required/role-required helpers, email/password validation), `notification_service.py` (creating notifications and activity-feed entries), `file_service.py` (secure upload validation and storage).
- **`frontend/js/`** — `api.js` and `common.js` are shared by every page (API client, toasts, modals, formatting helpers). `shell.js` renders the sidebar/topbar that's identical across all authenticated pages. Every other file (`dashboard.js`, `projects.js`, `tasks.js`, `comments.js`, `project_detail.js`, `notifications.js`, `profile.js`, `settings.js`, `invite.js`, `auth.js`) is scoped to one page or one closely related feature, and each is wrapped in an IIFE so that page-local variable names never collide with each other when multiple scripts are loaded on the same page.

## Multi-Tenant Isolation, Concretely

Every organization-scoped table (`projects`, `tasks`, `comments` via their task, `attachments`, `notifications`) carries an `organization_id` foreign key. Every route handler that accepts an `org_id`/`organization_id` (directly, or indirectly via a project/task lookup) performs this sequence before touching data:

```python
user = get_current_user()
membership = get_membership(user.id, org_id)
if not membership:
    return error_response("You do not have access to this workspace.", 403)
```

For endpoints protected by role (not just membership), `services/auth_service.py`'s `ROLE_RANK` dictionary (`viewer=0, member=1, admin=2, owner=3`) is used to compare the caller's role against the minimum required role for that action.

## Error Handling

Flask's `@app.errorhandler` decorators in `app.py` intercept 400/404/413/500 and return a consistent JSON envelope (`{"success": false, "message": "..."}`) instead of Flask's default HTML error pages or a raw Python traceback. Route-level validation errors use the same `error_response()` helper from `services/auth_service.py` so the shape is identical everywhere the frontend has to handle it.

## Frontend State

There is no client-side state management library. Each page keeps whatever state it needs in a small `Loopd<Page>` object (e.g. `LoopdProjectDetail`, `LoopdTaskDetail`) attached to `window`, and re-renders by regenerating HTML strings and reassigning `innerHTML` — deliberately simple, matching the "no framework" requirement. The one piece of state that persists across page loads is the active workspace ID, stored in `localStorage` under `loopd_active_org` (not sensitive data — just a UI preference, never used for authorization).
