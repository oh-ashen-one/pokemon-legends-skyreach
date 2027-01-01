#!/bin/sh
# Serves the game locally with whatever this computer already has. Usage: ./start.sh [port]
cd "$(dirname "$0")"
PORT="${1:-8765}"
[ -n "$NOOPEN" ] || ( sleep 1; (open "http://localhost:$PORT/${2}" || xdg-open "http://localhost:$PORT/${2}") >/dev/null 2>&1 ) &
if [ -z "$PERL_ONLY" ] && command -v node >/dev/null 2>&1; then exec node tools/serve.mjs "$PORT"
elif command -v perl >/dev/null 2>&1; then exec perl tools/serve.pl "$PORT"
else exec python3 -m http.server "$PORT" --bind 127.0.0.1; fi
