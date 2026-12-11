#!/usr/bin/env bash
# Container entrypoint. MITDLE_ROLE picks what runs:
#   app (default)  API + client
#   worker         pg-boss jobs and cron
#   all            both in one container; exits when either stops
# Hyades can't override a container's command, so the role comes from an env var.
set -euo pipefail

case "${MITDLE_ROLE:-app}" in
  app) exec node server/dist/index.js ;;
  worker) exec node server/dist/worker.js ;;
  all)
    node server/dist/index.js &
    app=$!
    node server/dist/worker.js &
    worker=$!
    trap 'kill -TERM "$app" "$worker" 2>/dev/null' TERM INT
    set +e
    wait -n "$app" "$worker"
    status=$?
    kill -TERM "$app" "$worker" 2>/dev/null
    wait
    exit "$status"
    ;;
  *) echo "Unknown MITDLE_ROLE '${MITDLE_ROLE}' (use app, worker or all)" >&2; exit 64 ;;
esac
