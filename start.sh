#!/bin/bash
# Qwencraft launcher — serves the game locally.
# ES modules require http:// (opening index.html via file:// will not work).
# Uses server.py (no-store caching) so updates are never masked by stale files.
cd "$(dirname "$0")"
PORT="${1:-8080}"
echo "Qwencraft running at http://localhost:${PORT}"
echo "Press Ctrl+C to stop."
exec python3 server.py "$PORT"