#!/usr/bin/env bash
# Start this QwenPaw checkout in isolation from other local checkouts.
#
# Why isolation is needed (ports alone are not enough):
#   * Every checkout shares one data dir by default (~/.qwenpaw or ~/.copaw).
#     That dir holds config.json (with `last_api`), the SQLite databases,
#     secrets, memory and plugins. Two versions writing it at the same time
#     will overwrite each other's `last_api` and contend for the databases.
#   * The `qwenpaw` console script is an editable install pointing at ONE
#     checkout, so a second checkout would otherwise silently run the other
#     checkout's code.
#
# This script therefore pins three things per checkout:
#   QWENPAW_WORKING_DIR -> <repo>/.qwenpaw-local   (config / SQLite / secrets)
#   PYTHONPATH          -> <repo>/src              (this checkout's code)
#   backend 8089 / frontend 5888                   (no port clash)
#
# Usage:
#   ./scripts/dev-up.sh                 # backend + frontend
#   FRONTEND_ONLY=1 ./scripts/dev-up.sh
#   BACKEND_ONLY=1  ./scripts/dev-up.sh
#   NO_SEED=1       ./scripts/dev-up.sh # start from a blank data dir
#
# Override with: QWENPAW_PORT, VITE_PORT, PYTHON, NPM.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Windows Python does not understand MSYS paths such as /e/AI/... — it would
# resolve them relative to the current drive (E:/e/AI/...). Always hand the
# Windows form to Python; keep the POSIX form for shell/npm use.
ROOT_WIN="$(cd "$ROOT" && pwd -W 2>/dev/null || echo "$ROOT")"
LOCAL_DIR="$ROOT_WIN/.qwenpaw-local"
BACKEND_PORT="${QWENPAW_PORT:-8089}"
FRONTEND_PORT="${VITE_PORT:-5888}"
PY="${PYTHON:-python}"
NPM="${NPM:-npm}"

export QWENPAW_WORKING_DIR="$LOCAL_DIR"
# src/ plus the in-repo qwenpawmail-mcp package: the global editable install
# only exposes ONE checkout, so this checkout has to put its own sources on
# sys.path or `qwenpaw` would import another copy's code.
export PYTHONPATH="$ROOT_WIN/src:$ROOT_WIN/packages/qwenpawmail-mcp/src${PYTHONPATH:+:$PYTHONPATH}"
export QWENPAW_PORT="$BACKEND_PORT"
export VITE_PORT="$FRONTEND_PORT"
export VITE_PROXY_TARGET="http://localhost:$BACKEND_PORT"

# First run: carry over config + secrets from the global data dir so this
# instance starts with the same providers instead of a blank slate. Heavy
# directories (workspaces, local_models, logs) are deliberately left behind.
if [ ! -d "$LOCAL_DIR" ] && [ "${NO_SEED:-0}" != "1" ]; then
  SEED_SRC="$(env -u QWENPAW_WORKING_DIR -u PYTHONPATH "$PY" -c \
    'from qwenpaw.constant import WORKING_DIR; print(WORKING_DIR)' 2>/dev/null || true)"
  if [ -n "$SEED_SRC" ] && [ -d "$SEED_SRC" ]; then
    echo "[dev-up] seeding $LOCAL_DIR from $SEED_SRC"
    mkdir -p "$LOCAL_DIR"
    [ -f "$SEED_SRC/config.json" ] && cp "$SEED_SRC/config.json" "$LOCAL_DIR/config.json"
    [ -d "${SEED_SRC}.secret" ] && cp -r "${SEED_SRC}.secret" "${LOCAL_DIR}.secret"
  fi
fi

BACKEND_PID=""
FRONTEND_PID=""

stop_pid() {
  local pid="$1"
  [ -n "$pid" ] || return 0
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*)
      taskkill //F //T //PID "$pid" >/dev/null 2>&1 || true
      ;;
    *)
      kill "$pid" 2>/dev/null || true
      ;;
  esac
}

cleanup() {
  stop_pid "$FRONTEND_PID"
  stop_pid "$BACKEND_PID"
}
trap cleanup EXIT INT TERM

# /api/healthz answers 503 while agents finish loading, so "any HTTP answer"
# counts as up — the console renders the starting state on its own.
backend_ready() {
  curl -s --noproxy '*' -o /dev/null --max-time 5 \
    "http://127.0.0.1:$BACKEND_PORT/api/healthz"
  local code=$?
  [ "$code" -eq 0 ] || [ "$code" -eq 22 ]
}

if [ "${FRONTEND_ONLY:-0}" != "1" ]; then
  echo "[dev-up] backend  -> http://127.0.0.1:$BACKEND_PORT  (data: $LOCAL_DIR)"
  "$PY" -m qwenpaw app --host 127.0.0.1 --port "$BACKEND_PORT" &
  BACKEND_PID=$!

  for _ in $(seq 1 180); do
    backend_ready && break
    sleep 1
  done
  if ! backend_ready; then
    echo "[dev-up] backend did not become healthy on port $BACKEND_PORT" >&2
    exit 1
  fi
fi

if [ "${BACKEND_ONLY:-0}" != "1" ]; then
  echo "[dev-up] frontend -> http://localhost:$FRONTEND_PORT"
  (cd "$ROOT/console" && "$NPM" run dev) &
  FRONTEND_PID=$!
fi

echo "[dev-up] running. Ctrl-C to stop both."
wait
