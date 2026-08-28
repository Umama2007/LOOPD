# LOOPD — Setup Guide

## Prerequisites

- **Python 3.9 or newer.** Check with `python3 --version` (macOS/Linux) or `python --version` (Windows). If you don't have it, install from [python.org/downloads](https://www.python.org/downloads/). On Windows, make sure to check **"Add Python to PATH"** during installation.
- A modern web browser (Chrome, Firefox, Safari, Edge). No other software is required — LOOPD has no separate frontend build step or Node.js dependency.

## Option A: One-Command Setup (Recommended)

### Windows
Double-click `start.bat`, or from a command prompt:
```
start.bat
```

### macOS / Linux
```bash
chmod +x start.sh    # first time only
./start.sh
```

Either script will:
1. Verify Python 3 is installed
2. Create a virtual environment at `.venv` in the project root
3. Install everything in `backend/requirements.txt`
4. Create `backend/data/` and `backend/uploads/` if they don't exist
5. Copy `.env.example` to `.env` if you don't already have one
6. Start the Flask server
7. Open `http://127.0.0.1:5000` in your default browser

On subsequent runs, the script detects the existing virtual environment and unchanged dependencies and skips the reinstall step, so startup after the first run is fast.

## Option B: Manual Setup

```bash
# From the LOOPD project root
python3 -m venv .venv

# Activate the virtual environment
source .venv/bin/activate        # macOS/Linux
.venv\Scripts\activate           # Windows (cmd)
.venv\Scripts\Activate.ps1       # Windows (PowerShell)

# Install dependencies
pip install --upgrade pip
pip install -r backend/requirements.txt

# Set up environment variables
cp .env.example .env             # macOS/Linux
copy .env.example .env           # Windows

# Run the app
cd backend
python app.py
```

Then open `http://127.0.0.1:5000`.

## First Run

On first startup, LOOPD automatically:
- Creates `backend/data/loopd.db` (SQLite) and all tables
- If `LOOPD_SEED_DEMO=true` (the default) and the database is empty, seeds a demo workspace ("Acme Studio") with 3 users, 3 projects, and 8 tasks. Log in with:
  - **Email:** `demo@loopd.app`
  - **Password:** `demo1234`

To start with a completely empty database instead, set `LOOPD_SEED_DEMO=false` in `.env` before the first run.

## Changing the Port

By default LOOPD runs on port 5000. To use a different port:

```bash
# macOS/Linux
PORT=8080 ./start.sh

# Windows
set PORT=8080 && start.bat

# Manual
PORT=8080 python backend/app.py
```

## Stopping the Server

- **start.sh:** press `Ctrl+C` in the terminal running it — this also cleans up the background Flask process.
- **start.bat:** close the "LOOPD Server" window it opened.
- **Manual:** press `Ctrl+C` in the terminal running `python app.py`.

## Resetting the Database

To wipe all data and start fresh:
```bash
rm backend/data/loopd.db      # macOS/Linux
del backend\data\loopd.db     # Windows
```
Restart the app — a new empty (or freshly-seeded, if `LOOPD_SEED_DEMO=true`) database will be created automatically.

## Verifying the Install

Once running, confirm:
1. `http://127.0.0.1:5000/` shows the LOOPD landing page
2. You can register a new account, or log in with the demo account
3. The dashboard loads with live (not placeholder) statistics

If any of these fail, see the [Troubleshooting](../README.md#troubleshooting) section of the main README.
