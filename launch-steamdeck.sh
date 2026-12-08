#!/usr/bin/env bash
# Xmas Advent Arcade — Auto-Updating Steam Deck Gaming Mode Launcher
# Clone once on Steam Deck, add this script as a Non-Steam Game, and every time
# you hit Play in Gaming Mode it pulls the newest Advent Calendar games automatically!

set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
SERVER_PID=""

cleanup() {
  if [[ -n "$SERVER_PID" ]]; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# 1. Auto-update from git if online (fast 4s timeout so offline play boots immediately)
if command -v git >/dev/null 2>&1 && [[ -d "$DIR/.git" ]]; then
  if command -v timeout >/dev/null 2>&1; then
    timeout 4 git -C "$DIR" pull --ff-only --quiet >/dev/null 2>&1 || true
  else
    git -C "$DIR" pull --ff-only --quiet >/dev/null 2>&1 || true
  fi
  chmod +x "$DIR/launch-steamdeck.sh" 2>/dev/null || true
fi

REV="local"
if command -v git >/dev/null 2>&1 && [[ -d "$DIR/.git" ]]; then
  REV="$(git -C "$DIR" rev-parse --short HEAD 2>/dev/null || echo local)"
fi

# 2. Serve locally with Cache-Control: no-store so newly pulled days appear immediately
if command -v python3 >/dev/null 2>&1; then
  PORT="$(python3 -c '
import socket
s = socket.socket()
try:
    s.bind(("127.0.0.1", 4180))
    print(4180)
except OSError:
    s.bind(("127.0.0.1", 0))
    print(s.getsockname()[1])
finally:
    s.close()
')"
  python3 - "$PORT" "$DIR" >/dev/null 2>&1 <<'PY' &
import sys, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

port = int(sys.argv[1])
directory = sys.argv[2]

class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()
    def log_message(self, format, *args):
        pass

handler = functools.partial(NoCacheHandler, directory=directory)
ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
PY
  SERVER_PID=$!
  sleep 0.35
  URL="http://127.0.0.1:${PORT}/index.html?deck=1&v=${REV}"
else
  URL="file://${DIR}/index.html?deck=1&v=${REV}"
fi

CHROME_FLAGS=(
  "--kiosk"
  "--start-fullscreen"
  "--autoplay-policy=no-user-gesture-required"
  "--no-first-run"
  "--disable-infobars"
  "--disable-session-crashed-bubble"
  "--app=${URL}"
)

if command -v flatpak >/dev/null 2>&1; then
  for app in com.google.Chrome org.chromium.Chromium com.microsoft.Edge com.brave.Browser; do
    if flatpak info "$app" >/dev/null 2>&1; then
      flatpak run "$app" "${CHROME_FLAGS[@]}"
      exit $?
    fi
  done
  if flatpak info org.mozilla.firefox >/dev/null 2>&1; then
    flatpak run org.mozilla.firefox --kiosk "$URL"
    exit $?
  fi
fi

for bin in google-chrome chromium chromium-browser microsoft-edge brave-browser; do
  if command -v "$bin" >/dev/null 2>&1; then
    "$bin" "${CHROME_FLAGS[@]}"
    exit $?
  fi
done

if command -v firefox >/dev/null 2>&1; then
  firefox --kiosk "$URL"
  exit $?
fi

echo "No supported browser found. Install Google Chrome, Chromium, Microsoft Edge, or Firefox from Discover." >&2
exit 1
