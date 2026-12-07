#!/usr/bin/env python3
"""GodotScript bridge: HTTP (browser extension) <-> TCP (Godot editor plugin).

- Listens on http://127.0.0.1:8766 (localhost only, no auth needed: loopback only).
- Forwards tool calls to the Godot plugin on 127.0.0.1:8265 (line-based JSON).
- No dependencies beyond Python 3.8+ stdlib.
"""

import json
import socket
import threading
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

GODOT_HOST = "127.0.0.1"
GODOT_PORT = 8265
HTTP_PORT = 8766
MAX_BODY = 8 * 1024 * 1024

_id_lock = threading.Lock()
_next_id = 0


def _req_id():
    global _next_id
    with _id_lock:
        _next_id += 1
        return _next_id


def call_godot(tool, args, timeout=180):
    req = {"id": _req_id(), "tool": tool, "args": args or {}}
    payload = (json.dumps(req) + "\n").encode("utf-8")
    with socket.create_connection((GODOT_HOST, GODOT_PORT), timeout=timeout) as s:
        s.settimeout(timeout)
        s.sendall(payload)
        buf = b""
        while not buf.endswith(b"\n"):
            chunk = s.recv(65536)
            if not chunk:
                break
            buf += chunk
    if not buf:
        raise RuntimeError("empty response from Godot (is the plugin enabled?)")
    return json.loads(buf.decode("utf-8"))


def godot_alive():
    try:
        return bool(call_godot("ping", {}, timeout=5).get("ok"))
    except Exception:
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "GodotScriptBridge/0.1"

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.startswith("/health"):
            alive = godot_alive()
            self._json(200, {"ok": True, "bridge": True, "godot": alive})
        else:
            self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if not self.path.startswith("/rpc"):
            self._json(404, {"ok": False, "error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            if length <= 0 or length > MAX_BODY:
                self._json(400, {"ok": False, "error": "bad body size"})
                return
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            tool = str(body.get("tool", ""))
            args = body.get("args") or {}
            if not tool:
                self._json(400, {"ok": False, "error": "missing 'tool'"})
                return
            resp = call_godot(tool, args)
            self._json(200, resp)
        except ConnectionRefusedError:
            self._json(502, {"ok": False, "error": "cannot reach Godot on 127.0.0.1:8265 - enable the GodotScript plugin"})
        except (socket.timeout, TimeoutError):
            self._json(504, {"ok": False, "error": "Godot timed out (a long operation may still be running in the editor)"})
        except Exception as e:
            self._json(500, {"ok": False, "error": "bridge error: %s" % e})

    def log_message(self, fmt, *args):
        pass


def main():
    port = HTTP_PORT
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print("usage: bridge.py [port]", file=sys.stderr)
            sys.exit(2)
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"[GodotScript] bridge listening on http://127.0.0.1:{port}")
    print(f"[GodotScript] forwarding to Godot plugin on {GODOT_HOST}:{GODOT_PORT}")
    print("[GodotScript] Ctrl+C to stop")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
