# LOOPD — Testing

This document describes how LOOPD was actually tested during development, and how you can re-run equivalent checks yourself. Nothing in this document describes hypothetical or assumed-passing tests — every item below was executed against the running application.

## How Testing Was Done

Two layers of testing were used:

1. **Direct API testing** (`curl`) against the running Flask server, to verify backend logic, permissions, and data isolation independent of the frontend.
2. **Real browser testing** (headless Chromium via Puppeteer) driving the actual frontend — clicking buttons, filling forms, checking rendered DOM, and capturing screenshots — to catch issues that API testing alone can't, such as JavaScript errors, broken layouts, and UI wiring bugs.

This second layer caught three serious bugs that API testing alone had missed:
- A global-scope variable collision that threw `SyntaxError` and broke JavaScript on every page that loaded more than one page-specific script (i.e. almost every authenticated page)
- A temporal-dead-zone bug that crashed every "Cancel" button and every confirmation dialog (including every delete flow) in the app
- A CSS Grid layout bug where an unstyled mobile-menu overlay element consumed a grid column at desktop widths, pushing the entire topbar and page content off-screen below the fold on every authenticated page

All three were found, fixed, and re-verified before this document was written.

## Authentication

| Test | Result |
|---|---|
| Register a new account | Pass — account created, session set, redirected to dashboard |
| Register with an already-used email | Pass — 409, clear error message, no duplicate created |
| Login with correct credentials | Pass — session set, redirected to dashboard |
| Login with wrong password | Pass — 401, generic "Invalid email or password" |
| Logout | Pass — session cleared, subsequent requests return 401 |
| Session persists across page navigation | Pass — verified via /api/auth/me returning the user on every page load |

## Multi-Tenancy (Critical)

| Test | Result |
|---|---|
| Create Workspace A (owned by User 1) and Workspace B (owned by User 2) | Pass |
| User 2 (not a member of A) requests GET /api/organizations/{A} | Pass — 403 |
| User 2 requests a project belonging to Workspace A directly by ID | Pass — 403 |
| User 2 searches within Workspace A's ID for a term matching a Workspace-A-only project | Pass — blocked, search requires membership in the queried org |
| User 1 invites User 2 to Workspace A; User 2 accepts | Pass — User 2 now sees Workspace A in their workspace list and can access its data with the granted role |
| Dashboard/search/task list endpoints all re-check membership per request, not just once per session | Pass — verified by inspecting every route handler |

## Roles

| Test | Result |
|---|---|
| Owner can delete the workspace | Pass |
| Admin cannot delete the workspace | Pass — no delete button shown; API also returns 403 if called directly |
| Admin can invite Members/Viewers but not Admins | Pass — 403 when an Admin attempts to invite an Admin |
| Only Owner can invite an Admin | Pass |
| Member can change a task's status but not its title/priority/assignee | Pass — verified via direct API call with a Member session |
| Viewer cannot create/edit projects or tasks, or comment | Pass — 403 on all such attempts |
| A member cannot remove/demote someone with an equal or higher role (unless Owner) | Pass |

## Projects

| Test | Result |
|---|---|
| Create project | Pass — appears in project list and dashboard immediately |
| Read (list + detail) | Pass |
| Update (name, description, status, priority, dates, members) | Pass |
| Delete (with confirmation dialog) | Pass — cascades, its tasks are also gone |
| Progress bar reflects actual task completion, recalculates live | Pass — verified by completing a task via the Kanban board and watching the project progress bar update without a page reload |

## Tasks

| Test | Result |
|---|---|
| Create (from project page and from the global "New" menu) | Pass — both paths tested; the global "New" menu bug (empty project list) was found and fixed |
| Assign to a workspace member | Pass — assignee notified |
| Update status via Kanban drag-and-drop | Pass |
| Update status via the dropdown fallback (present on every card) | Pass — works independently of drag-and-drop |
| Update priority, due date | Pass |
| Delete (with confirmation dialog) | Pass |

## Comments

| Test | Result |
|---|---|
| Create comment | Pass |
| Edit own comment | Pass — shows "edited" indicator afterward |
| Attempt to edit another user's comment as a Member | Pass — 403 |
| Admin/Owner can edit or delete anyone's comment | Pass |
| Delete own comment | Pass |

## Files

| Test | Result |
|---|---|
| Upload a valid file (.txt tested end-to-end via the UI) | Pass — appears in the task's attachment list immediately |
| Upload an invalid file type (.exe) | Pass — rejected with 422 and a clear message, both via direct API and via the UI |
| Download a file | Pass — original filename preserved |
| Delete a file (as uploader) | Pass |
| Access a file belonging to another organization | Pass — 403 |

## Notifications

| Test | Result |
|---|---|
| Generated on invitation, task assignment, task status change, comment, file upload, member joining | Pass — all verified to appear in the recipient's notification list |
| Unread count badge shown on bell and sidebar nav item | Pass |
| Mark one as read | Pass |
| Mark all as read | Pass |
| Delete a notification | Pass |

## Responsive UI

Tested with headless Chromium at exactly the required widths, checking `document.documentElement.scrollWidth` against `clientWidth` to catch any horizontal overflow:

| Width | Dashboard | Projects | Notifications | Settings | Profile |
|---|---|---|---|---|---|
| 320px | Pass | Pass | Pass | Pass | Pass |
| 375px | Pass | Pass | Pass | Pass | Pass |
| 768px | Pass | Pass | Pass | Pass | Pass |
| 1024px | Pass | Pass | Pass | Pass | Pass |
| 1440px | Pass | Pass | Pass | Pass | Pass |

The sidebar correctly transforms into a slide-out mobile menu (with scrim overlay) below 900px, verified visually via screenshot.

## Launcher Scripts

| Test | Result |
|---|---|
| start.sh on a clean environment (no existing .venv) | Pass — detects Python, creates venv, installs deps, prepares DB, starts server, confirms readiness via polling |
| start.sh on a second run (existing .venv, unchanged deps) | Pass — skips venv creation and dependency reinstall, confirmed via cached-hash check |
| start.sh in an environment with no GUI browser opener available | Pass — fails gracefully with a warning instead of killing the server (this exact bug was found and fixed: `set -e` was originally causing the whole script, including the running server, to exit if the browser-open command failed) |
| start.sh graceful shutdown via Ctrl+C/SIGTERM | Pass — both the launcher script and the underlying Flask server process are cleanly terminated |
| start.bat | Written to mirror the same steps as start.sh (Python detection via python/py -3, venv creation/reuse, hash-based dependency caching via certutil, directory setup, server start in a separate window, readiness polling, browser open). Not executable in this Linux-based development environment — could not be run end-to-end. Review it carefully or report issues if you hit problems on Windows. |

## What Was Not Tested

In the interest of an accurate account rather than an inflated one:
- start.bat was written carefully but not executed, since this development environment has no Windows shell available.
- Load/concurrency testing was not performed. LOOPD uses Flask's built-in development server, which is explicitly documented (including in the server's own startup banner) as unsuitable for production traffic. Use a production WSGI server (e.g. gunicorn or waitress) behind a reverse proxy for real deployments.
- Cross-browser testing was limited to Chromium; Firefox/Safari-specific CSS quirks have not been independently verified.

## Re-Running These Tests Yourself

With the server running:

```bash
# Register two separate users
curl -c /tmp/user1.txt -X POST http://127.0.0.1:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"User One","email":"u1@example.com","password":"password123","confirmPassword":"password123"}'

curl -c /tmp/user2.txt -X POST http://127.0.0.1:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"User Two","email":"u2@example.com","password":"password123","confirmPassword":"password123"}'

# User 1 creates a workspace
curl -b /tmp/user1.txt -X POST http://127.0.0.1:5000/api/organizations \
  -H "Content-Type: application/json" -d '{"name":"Private Workspace"}'

# User 2 should NOT be able to see or access it -- replace <id> with the returned org id
curl -b /tmp/user2.txt http://127.0.0.1:5000/api/organizations/<id>
# Expect: {"success": false, "message": "You do not have access to this workspace."}
```
