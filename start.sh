#!/bin/sh
# Serves the game locally. Usage: ./start.sh [port]
cd "$(dirname "$0")"
PORT="${1:-8765}"
( sleep 1; (open "http://localhost:$PORT/${2}" || xdg-open "http://localhost:$PORT/${2}") >/dev/null 2>&1 ) &
if command -v node >/dev/null 2>&1; then exec node tools/serve.mjs "$PORT"; else exec python3 -m http.server "$PORT"; fi
