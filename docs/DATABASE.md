# LOOPD — Database Documentation

LOOPD uses SQLite by default (`backend/data/loopd.db`), accessed exclusively through the SQLAlchemy ORM (`Flask-SQLAlchemy`). Tables are created automatically on first startup via `db.create_all()` — there is no separate migration tool in this version; if you change a model's columns during development, delete the `.db` file and restart to regenerate the schema.

## Entity-Relationship Overview

```
User ──< Membership >── Organization
  │                          │
  │                          ├──< Project >── ProjectMember >── User
  │                          │        │
  │                          │        └──< Task
  │                          │              ├──< Comment
  │                          │              └──< Attachment
  │                          │
  │                          ├──< Invitation
  │                          ├──< Notification
  │                          └──< Activity
  │
  └── (creator/assignee/uploader FKs on Project, Task, Comment, Attachment)
```

## Tables

### `users`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| name | String(120) | |
| email | String(255) | unique, indexed |
| password_hash | String(255) | Werkzeug hash, never plaintext |
| avatar_color | String(20) | hex color for the initials avatar |
| created_at | DateTime | |

### `organizations`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| name | String(150) | |
| description | Text | |
| owner_id | Integer FK → users.id | |
| created_at | DateTime | |

### `memberships`
The join table between users and organizations, carrying a role.
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| user_id | Integer FK → users.id | indexed |
| organization_id | Integer FK → organizations.id | indexed |
| role | String(20) | `owner` / `admin` / `member` / `viewer` |
| created_at | DateTime | |

Unique constraint on `(user_id, organization_id)` — a user has exactly one role per organization.

### `invitations`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| organization_id | Integer FK → organizations.id | indexed |
| email | String(255) | indexed |
| role | String(20) | role to grant on acceptance |
| token | String(64) | unique, URL-safe random token |
| invited_by | Integer FK → users.id | |
| status | String(20) | `pending` / `accepted` / `revoked` / `expired` |
| expires_at | DateTime | defaults to 7 days from creation |
| created_at | DateTime | |

### `projects`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| organization_id | Integer FK → organizations.id | indexed |
| name | String(150) | |
| description | Text | |
| status | String(20) | `planning` / `active` / `on_hold` / `completed` |
| priority | String(20) | `low` / `medium` / `high` / `urgent` |
| start_date | Date | nullable |
| due_date | Date | nullable |
| created_by | Integer FK → users.id | |
| created_at / updated_at | DateTime | |

Progress and task counts are **never stored** — they're computed on the fly from the related `tasks` (see `Project.progress()`).

### `project_members`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| project_id | Integer FK → projects.id | indexed |
| user_id | Integer FK → users.id | indexed |
| added_at | DateTime | |

Unique constraint on `(project_id, user_id)`.

### `tasks`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| project_id | Integer FK → projects.id | indexed |
| organization_id | Integer FK → organizations.id | indexed (denormalized for fast tenant-scoped queries without a join) |
| title | String(200) | |
| description | Text | |
| status | String(20) | `todo` / `in_progress` / `review` / `done` |
| priority | String(20) | `low` / `medium` / `high` / `urgent` |
| assignee_id | Integer FK → users.id | nullable |
| created_by | Integer FK → users.id | |
| due_date | Date | nullable |
| created_at / updated_at | DateTime | |

Deadline state (`overdue`/`due_today`/`due_soon`/`upcoming`/`completed`/`none`) is computed at read time from `due_date` and `status`, never stored.

### `comments`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| task_id | Integer FK → tasks.id | indexed |
| user_id | Integer FK → users.id | |
| content | Text | max 5000 chars, enforced at the API layer |
| edited | Boolean | set true on first edit |
| created_at / updated_at | DateTime | |

### `attachments`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| organization_id | Integer FK → organizations.id | indexed |
| project_id | Integer FK → projects.id | nullable, indexed |
| task_id | Integer FK → tasks.id | nullable, indexed |
| uploaded_by | Integer FK → users.id | |
| original_name | String(255) | user-facing filename |
| stored_name | String(255) | unique, randomly generated on-disk filename |
| file_path | String(500) | relative path under `backend/uploads/` |
| file_size | Integer | bytes |
| mime_type | String(120) | |
| created_at | DateTime | |

### `notifications`
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| user_id | Integer FK → users.id | indexed |
| organization_id | Integer FK → organizations.id | nullable, indexed |
| type | String(50) | e.g. `task_assigned`, `comment_added`, `invitation` |
| title | String(200) | |
| message | Text | |
| related_id / related_type | Integer / String(30) | points back to the task/project/comment/invitation involved |
| is_read | Boolean | indexed |
| created_at | DateTime | |

### `activities`
A lightweight audit trail powering the dashboard's "Recent Activity" feed and each project's Activity tab.
| Column | Type | Notes |
|---|---|---|
| id | Integer PK | |
| organization_id | Integer FK → organizations.id | indexed |
| project_id | Integer FK → projects.id | nullable, indexed |
| task_id | Integer FK → tasks.id | nullable, indexed |
| user_id | Integer FK → users.id | |
| type | String(50) | e.g. `task_created`, `project_updated`, `member_joined` |
| message | Text | human-readable, pre-rendered at write time |
| created_at | DateTime | |

## Indexes

Foreign keys used in frequent lookups (`user_id`, `organization_id`, `project_id`, `task_id`, `assignee_id` implicitly via query, `is_read`) are explicitly indexed to keep dashboard, kanban, and notification queries fast even as data grows. `users.email` and `invitations.token` are unique-indexed since they're used for direct lookups (login, invitation acceptance).

## Migrating to PostgreSQL

Because every model and every query goes through SQLAlchemy's ORM (no raw SQL, no SQLite-specific functions), migrating is a matter of:
1. `pip install psycopg2-binary`
2. Set `DATABASE_URL=postgresql://user:password@host:5432/loopd` in `.env`
3. Restart the app — `db.create_all()` will create the same schema in Postgres

No model or route code needs to change.
