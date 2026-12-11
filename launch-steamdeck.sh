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

# 2. Serve locally on fixed port 4180 (keeps browser localStorage origin stable across deploys!)
#    + persists Stars & Hi-Scores to ~/.local/share/xmas-arcade-advent-save.json via /api/save
if command -v python3 >/dev/null 2>&1; then
  PID_FILE="/tmp/xmas-arcade-advent-server.pid"
  if [[ -f "$PID_FILE" ]]; then
    OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [[ -n "$OLD_PID" ]]; then kill "$OLD_PID" 2>/dev/null || true; fi
  fi
  if command -v pkill >/dev/null 2>&1; then
    pkill -f "[x]mas-arcade-advent-server-marker" 2>/dev/null || true
  fi
  sleep 0.15

  PORT="$(python3 -c '
import socket, time
port = 0
for _ in range(8):
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        s.bind(("127.0.0.1", 4180))
        port = 4180
        s.close()
        break
    except OSError:
        s.close()
        time.sleep(0.12)
if port == 0:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
print(port)
')"
  python3 - "$PORT" "$DIR" --xmas-arcade-advent-server-marker >/dev/null 2>&1 <<'PY' &
import sys, os, json, functools, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

port = int(sys.argv[1])
directory = sys.argv[2]
save_dir = os.path.expanduser("~/.local/share")
os.makedirs(save_dir, exist_ok=True)
save_path = os.path.join(save_dir, "xmas-arcade-advent-save.json")
save_lock = threading.Lock()

def load_save():
    try:
        with open(save_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, dict):
                return {"s": data.get("s", {}), "h": data.get("h", {})}
    except Exception:
        pass
    return {"s": {}, "h": {}}

def merge_save(incoming):
    with save_lock:
        cur = load_save()
        for k, v in (incoming.get("s") or {}).items():
            try:
                cur["s"][k] = max(int(cur["s"].get(k, 0)), min(3, max(0, int(v))))
            except Exception:
                pass
        for k, v in (incoming.get("h") or {}).items():
            try:
                cur["h"][k] = max(int(cur["h"].get(k, 0)), max(0, int(v)))
            except Exception:
                pass
        try:
            tmp_path = save_path + ".tmp"
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(cur, f)
            os.replace(tmp_path, save_path)
        except Exception:
            pass
        return cur

class ReusableHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True

class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()
    def do_GET(self):
        if self.path.split("?")[0] == "/api/save":
            body = json.dumps(load_save()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()
    def do_POST(self):
        if self.path.split("?")[0] == "/api/save":
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw = self.rfile.read(min(length, 65536))
            try:
                incoming = json.loads(raw.decode("utf-8"))
            except Exception:
                incoming = {}
            merged = merge_save(incoming if isinstance(incoming, dict) else {})
            body = json.dumps(merged).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()
    def log_message(self, format, *args):
        pass

handler = functools.partial(NoCacheHandler, directory=directory)
ReusableHTTPServer(("127.0.0.1", port), handler).serve_forever()
PY
  SERVER_PID=$!
  echo "$SERVER_PID" > "$PID_FILE"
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
