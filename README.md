# LOOPD

**Work together. Stay in the loop.**

One simple workspace for your projects, tasks, and team.

LOOPD is a fully functional, multi-tenant project-management web application. Teams create workspaces, invite members, organize work into projects, track tasks on a Kanban board, comment, attach files, and get notified when things change — all backed by a real Flask API and SQLite database, not mock data.

---

## Table of Contents

1. [What is LOOPD?](#what-is-loopd)
2. [Features](#features)
3. [Technology Stack](#technology-stack)
4. [Project Structure](#project-structure)
5. [Installation](#installation)
6. [Running the Application](#running-the-application)
7. [Using start.bat (Windows)](#using-startbat-windows)
8. [Using start.sh (macOS/Linux)](#using-startsh-macoslinux)
9. [Database](#database)
10. [Authentication](#authentication)
11. [Roles](#roles)
12. [Multi-Tenancy](#multi-tenancy)
13. [File Uploads](#file-uploads)
14. [API](#api)
15. [Environment Variables](#environment-variables)
16. [Security](#security)
17. [Troubleshooting](#troubleshooting)
18. [Testing](#testing)
19. [Future Improvements](#future-improvements)

---

## What is LOOPD?

LOOPD is a Gen-Z-flavored, Linear/Notion-inspired project management tool. A user signs up, creates a workspace ("organization"), invites teammates by email with a specific role, creates projects, breaks projects into tasks, tracks those tasks on a Kanban board, comments and attaches files on individual tasks, and gets notified as things change. Everything shown in the UI — dashboard stats, project progress bars, task counts — is computed live from the database. There is no hardcoded or fake data outside of the optional demo seed described below.

## Features

- **Real authentication** — registration, login, logout, server-side sessions, hashed passwords (Werkzeug)
- **Multi-tenant workspaces** — users belong to multiple organizations; data is strictly isolated per organization
- **Role-based access control** — Owner, Admin, Member, Viewer, enforced on the backend
- **Invitations** — token-based, expiring, with duplicate/expired handling and a dedicated accept flow for both existing and brand-new users
- **Projects** — full CRUD, status/priority, start/due dates, team members, live progress calculated from tasks
- **Tasks** — full CRUD, status/priority/assignee/due date, Kanban board with drag-and-drop and a dropdown fallback for accessibility and mobile
- **Comments** — author-only edit/delete (or admin/owner override), timestamps, edited indicator
- **File attachments** — extension + size validated uploads, tenant-isolated storage and downloads
- **Notifications** — generated for invites, assignments, status changes, comments, uploads, and new members; unread badge, mark-as-read, mark-all-read
- **Dashboard** — live stats (my tasks by status, recent projects, upcoming deadlines, recent activity) — all computed from the database on every request
- **Global search** — projects, tasks, and people, scoped to the active workspace
- **Filtering & sorting** — by status, priority, assignee, due date, and free-text search on both projects and tasks
- **Responsive design** — tested at 320/375/768/1024/1440px with no horizontal overflow
- **Toasts, empty states, loading states, confirm dialogs** throughout — the UI never leaves you guessing whether an action worked

## Technology Stack

**Frontend:** HTML5, CSS3, vanilla JavaScript (no framework), Fetch API

**Backend:** Python 3, Flask, Flask-CORS, Flask-SQLAlchemy, Werkzeug (password hashing), python-dotenv

**Database:** SQLite by default (`backend/data/loopd.db`), designed so a future migration to PostgreSQL only requires changing `DATABASE_URL` — every query goes through the SQLAlchemy ORM

## Project Structure

```
LOOPD/
├── start.bat                 # Windows launcher
├── start.sh                  # macOS/Linux launcher
├── README.md
├── LICENSE
├── .gitignore
├── .env.example
│
├── backend/
│   ├── app.py                 # App factory, blueprint registration, error handlers
│   ├── config.py               # Configuration from environment variables
│   ├── seed.py                  # Optional demo-data seeding
│   ├── requirements.txt
│   ├── routes/                  # One blueprint per resource
│   ├── models/                    # SQLAlchemy models
│   ├── services/                    # Auth/permission helpers, notifications, file handling
│   ├── data/                          # SQLite database file lives here
│   └── uploads/                        # Uploaded files live here (per-organization subfolders)
│
├── frontend/
│   ├── *.html                  # One HTML file per page
│   ├── css/                      # variables, global, components, pages, responsive
│   └── js/                        # api client, shared utilities, one module per page/feature
│
└── docs/
    ├── ARCHITECTURE.md
    ├── API.md
    ├── DATABASE.md
    ├── FEATURES.md
    ├── SETUP.md
    └── TESTING.md
```

## Installation

**Requirements:** Python 3.9 or newer.

The easiest way to install and run LOOPD is with the launcher script for your platform — see below. If you'd rather do it manually:

```bash
cd LOOPD
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cp .env.example .env
python backend/app.py
```

Then open `http://127.0.0.1:5000` in your browser.

## Running the Application

LOOPD serves both the API and the frontend from a single Flask process on `http://127.0.0.1:5000`. There is nothing else to start — no separate frontend dev server, no build step.

## Using start.bat (Windows)

Double-click `start.bat`, or run it from a command prompt:

```
start.bat
```

It will:
1. Check that Python 3 is installed (and tell you where to get it if not — [python.org/downloads](https://www.python.org/downloads/))
2. Create a virtual environment at `.venv` (skipped if it already exists)
3. Upgrade pip and install `backend/requirements.txt` (skipped if already installed and unchanged)
4. Create `backend/data` and `backend/uploads` if missing
5. Start the Flask server in its own window
6. Open LOOPD in your default browser

To stop the server, close the "LOOPD Server" window it opens.

## Using start.sh (macOS/Linux)

```bash
chmod +x start.sh   # first time only
./start.sh
```

It performs the same steps as `start.bat`: Python check, virtual environment setup, dependency installation (cached via a hash of `requirements.txt` so it doesn't reinstall every run), database/upload directory creation, server startup, and opening your default browser. Press `Ctrl+C` in the terminal to stop the server — the script cleans up the background server process for you.

This script has been tested end-to-end (Python detection, venv creation/reuse, dependency caching, server startup, readiness polling, and graceful shutdown via `Ctrl+C`) on Linux.

## Database

LOOPD uses SQLite by default, stored at `backend/data/loopd.db`. Tables are created automatically the first time the app starts — there is no separate migration step to run. If `LOOPD_SEED_DEMO=true` (the default) and the database is empty, a demo workspace ("Acme Studio") with sample users, projects, and tasks is created; this only happens once and never overwrites existing data. See [docs/DATABASE.md](docs/DATABASE.md) for the full schema.

**Migrating to PostgreSQL:** every query goes through SQLAlchemy's ORM. To switch databases, install a Postgres driver (e.g. `psycopg2-binary`) and set `DATABASE_URL` in `.env` to your Postgres connection string — no application code changes are required.

## Authentication

Real, server-side session-based authentication:
- Passwords are hashed with Werkzeug's `generate_password_hash` / `check_password_hash` — never stored in plaintext, never logged
- Sessions are stored server-side via Flask's signed session cookie (`HttpOnly`, `SameSite=Lax`) — credentials are never placed in `localStorage`
- Registration validates name, email format, password length (8+ characters), password confirmation, and duplicate emails
- Login validates credentials and returns a generic "Invalid email or password" message (it does not reveal whether the email exists)

Demo account (created only if demo seeding is enabled): `demo@loopd.app` / `demo1234`

## Roles

Four roles exist per workspace, enforced **server-side** on every request (never just hidden in the UI):

| Role | Manage workspace/members | Create/edit/delete projects | Create/edit tasks | Comment / upload | View only |
|---|---|---|---|---|---|
| Owner | ✅ | ✅ | ✅ | ✅ | |
| Admin | ✅ (cannot transfer ownership) | ✅ | ✅ | ✅ | |
| Member | | | ✅ (own scope) | ✅ | |
| Viewer | | | | | ✅ |

See [docs/FEATURES.md](docs/FEATURES.md) for the exact permission matrix per endpoint.

## Multi-Tenancy

A user can belong to many workspaces (organizations). Every organization-scoped query first checks that the requesting user has a `Membership` row for that organization; if not, the API returns `403 Forbidden`. Projects, tasks, comments, attachments, and notifications all carry an `organizationId`/`organization_id` foreign key, so data from one workspace is never returned to a user who isn't a member of it. This is verified in [docs/TESTING.md](docs/TESTING.md).

## File Uploads

Files are stored on disk under `backend/uploads/<organization_id>/` using a randomly generated filename (the original filename is preserved only in the database, never used as the on-disk name, to prevent path traversal or overwrite attacks). Allowed extensions: `pdf, png, jpg, jpeg, webp, gif, doc, docx, xls, xlsx, zip, txt, csv`. Maximum size: 15MB. Every attachment is tied to an organization, project, task, and uploader, and downloads are only permitted to members of that organization.

## API

See [docs/API.md](docs/API.md) for the complete endpoint reference. All endpoints are prefixed with `/api` and return JSON in the shape `{"success": true/false, ...}`.

## Environment Variables

See `.env.example` for the full list with descriptions. Copy it to `.env` before running manually (the launcher scripts do this for you automatically):

```
SECRET_KEY=...          # Flask session signing key — generate a real one for anything beyond local use
DATABASE_URL=...        # optional — defaults to local SQLite
LOOPD_SEED_DEMO=true    # seed demo data on first run if the database is empty
FLASK_DEBUG=false
PORT=5000
```

## Security

- Passwords hashed with Werkzeug, never logged, never returned in API responses
- All authorization enforced server-side via decorators/checks in `services/auth_service.py` — frontend hides buttons a role can't use, but the backend independently re-checks every request
- SQLAlchemy ORM used throughout (no raw string-interpolated SQL, no injection surface)
- Secure filenames and randomly generated storage names for uploads; extension allow-list and size limit enforced
- Session cookies are `HttpOnly` and `SameSite=Lax`
- Centralized error handling — raw Python tracebacks are never sent to the client; a generic "Something went wrong" message is returned for unexpected 500s and logged server-side instead
- Secrets are read from environment variables (`.env`, gitignored) — never hardcoded or committed

## Troubleshooting

**"Python 3 was not found"** — Install Python 3.9+ from [python.org/downloads](https://www.python.org/downloads/) and make sure "Add Python to PATH" is checked during installation (Windows), then re-run the launcher.

**Port 5000 already in use** — Set a different port before starting: `PORT=5050 ./start.sh` (macOS/Linux) or `set PORT=5050 && start.bat` (Windows).

**Dependencies fail to install** — Delete the `.venv` folder and re-run the launcher to force a clean reinstall.

**Login says "Invalid email or password" but you're sure it's right** — Passwords are case-sensitive; also confirm you registered with that exact email (registration lower-cases emails automatically to avoid duplicate-with-different-case accounts).

**File upload rejected** — Check the extension is in the allowed list and the file is under 15MB.

**Changes to the database schema during development** — Since `db.create_all()` only creates tables that don't yet exist, if you change a model's columns during development, delete `backend/data/loopd.db` and restart to get a fresh schema (this will also lose any data in it).

## Testing

See [docs/TESTING.md](docs/TESTING.md) for the full test plan and results, including how multi-tenant isolation, role enforcement, and every CRUD flow were verified against the running application (not just written and assumed to work).

## Future Improvements

- Real-time updates via WebSockets (currently the UI polls/re-fetches on navigation, it does not push live updates to other open tabs)
- Recurring tasks and task dependencies
- Email delivery for invitations (currently invitations are visible in-app and via a shareable link; there is no outbound email/SMTP integration)
- Drag-and-drop file upload zone (currently a button-triggered file picker)
- Dark mode
- PostgreSQL as a first-class documented deployment target with a provided Docker Compose file
