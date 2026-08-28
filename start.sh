#!/usr/bin/env bash
#
# LOOPD launcher for macOS / Linux.
#
# This script sets up a local Python virtual environment, installs
# dependencies, prepares the database, starts the Flask backend, and
# opens LOOPD in your default browser — all with one command:
#
#   ./start.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend"
VENV_DIR="$SCRIPT_DIR/.venv"
PORT="${PORT:-5000}"
URL="http://127.0.0.1:${PORT}"

BOLD="\033[1m"
GREEN="\033[0;32m"
RED="\033[0;31m"
YELLOW="\033[0;33m"
RESET="\033[0m"

info()  { echo -e "${BOLD}$1${RESET}"; }
ok()    { echo -e "${GREEN}✓${RESET} $1"; }
warn()  { echo -e "${YELLOW}!${RESET} $1"; }
fail()  { echo -e "${RED}✗ $1${RESET}"; exit 1; }

echo ""
echo -e "${BOLD}  LOOPD${RESET}"
echo "  Work together. Stay in the loop."
echo ""

# ---------------------------------------------------------------------------
# 1. Check Python
# ---------------------------------------------------------------------------
info "Checking Python..."

PYTHON_BIN=""
for candidate in python3 python; do
  if command -v "$candidate" >/dev/null 2>&1; then
    version=$("$candidate" -c 'import sys; print(sys.version_info[0])' 2>/dev/null || echo "0")
    if [ "$version" = "3" ]; then
      PYTHON_BIN="$candidate"
      break
    fi
  fi
done

if [ -z "$PYTHON_BIN" ]; then
  fail "Python 3 was not found on this system.

  LOOPD requires Python 3.9 or newer. Please install it from:
    https://www.python.org/downloads/

  After installing, run this script again."
fi

PY_VERSION=$("$PYTHON_BIN" --version 2>&1)
ok "Found $PY_VERSION"

# ---------------------------------------------------------------------------
# 2. Create virtual environment (skip if it already exists)
# ---------------------------------------------------------------------------
if [ ! -d "$VENV_DIR" ]; then
  info "Creating virtual environment..."
  "$PYTHON_BIN" -m venv "$VENV_DIR" || fail "Could not create a virtual environment at $VENV_DIR"
  ok "Virtual environment created"
else
  ok "Virtual environment already exists"
fi

# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

# ---------------------------------------------------------------------------
# 3. Upgrade pip
# ---------------------------------------------------------------------------
info "Upgrading pip..."
python -m pip install --upgrade pip --quiet
ok "pip is up to date"

# ---------------------------------------------------------------------------
# 4. Install dependencies (only if requirements changed since last install)
# ---------------------------------------------------------------------------
REQUIREMENTS_FILE="$BACKEND_DIR/requirements.txt"
STAMP_FILE="$VENV_DIR/.requirements.stamp"

REQS_HASH=$(shasum "$REQUIREMENTS_FILE" 2>/dev/null | awk '{print $1}' || md5sum "$REQUIREMENTS_FILE" | awk '{print $1}')

if [ ! -f "$STAMP_FILE" ] || [ "$(cat "$STAMP_FILE" 2>/dev/null)" != "$REQS_HASH" ]; then
  info "Installing dependencies..."
  pip install -r "$REQUIREMENTS_FILE" --quiet || fail "Failed to install Python dependencies."
  echo "$REQS_HASH" > "$STAMP_FILE"
  ok "Dependencies installed"
else
  ok "Dependencies already installed"
fi

# ---------------------------------------------------------------------------
# 5. Prepare directories + database
# ---------------------------------------------------------------------------
info "Preparing database..."
mkdir -p "$BACKEND_DIR/data"
mkdir -p "$BACKEND_DIR/uploads"

if [ ! -f "$SCRIPT_DIR/.env" ] && [ -f "$SCRIPT_DIR/.env.example" ]; then
  cp "$SCRIPT_DIR/.env.example" "$SCRIPT_DIR/.env"
  warn "Created .env from .env.example — edit it to set a real SECRET_KEY before deploying."
fi

ok "Database directory ready (tables are created automatically on startup)"

# ---------------------------------------------------------------------------
# 6. Start the Flask backend
# ---------------------------------------------------------------------------
info "Starting server..."
cd "$BACKEND_DIR"

export PORT

python app.py &
SERVER_PID=$!

cleanup() {
  echo ""
  info "Stopping LOOPD server..."
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Wait for the server to respond before opening the browser
info "Waiting for the server to become ready..."
for i in $(seq 1 30); do
  if curl -s -o /dev/null "$URL/api/auth/me" 2>/dev/null; then
    break
  fi
  sleep 0.5
done

ok "Server is running at $URL"

# ---------------------------------------------------------------------------
# 7. Open the browser
# ---------------------------------------------------------------------------
info "Opening LOOPD..."
if command -v open >/dev/null 2>&1; then
  open "$URL" >/dev/null 2>&1 || warn "Could not open browser automatically. Please open $URL manually."
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 || warn "Could not open browser automatically. Please open $URL manually."
else
  warn "Could not detect a command to open your browser automatically."
  echo "  Please open $URL manually."
fi

echo ""
ok "LOOPD is running. Press Ctrl+C to stop the server."
echo ""

wait "$SERVER_PID"
