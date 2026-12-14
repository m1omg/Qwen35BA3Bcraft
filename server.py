#!/usr/bin/env python3
"""Qwencraft dev server — serves the game over HTTP with no-store caching.

Why not `python3 -m http.server`? Heuristic browser caching can serve a stale
mix of old config.js / ui.js after an update, which surfaces as baffling
in-game bugs (e.g. an empty build menu). no-store makes every reload run the
current code. ES modules require HTTP anyway (file:// breaks them).

Usage: ./start.sh  or  python3 server.py [port]
"""
import http.server
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()

    def guess_type(self, path):
        mime = super().guess_type(path)
        # .js must be a module even on quirky servers
        if path.endswith(".js") or path.endswith(".mjs"):
            return "text/javascript"
        if path.endswith(".glb"):
            return "model/gltf-binary"
        return mime


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer(("0.0.0.0", PORT), NoCacheHandler) as httpd:
        print(f"Qwencraft served at http://localhost:{PORT} (no-cache)")
        httpd.serve_forever()