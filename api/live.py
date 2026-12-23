"""Answers /api/live (scores, standings, draft) and /api/live?part=moves (trades, pickups, lineups), fresh from ESPN.

Runs on Vercel. The ESPN cookies are the environment variables ESPN_S2 and SWID; they go only to ESPN and never to the browser.
Answers are shared between visitors for a minute, so a busy day doesn't flood ESPN.
"""
import json, pathlib, sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import live


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        part = "moves" if parse_qs(urlparse(self.path).query).get("part") == ["moves"] else "league"
        try:
            code, body, cache = 200, live.answer(part), f"public, max-age=0, s-maxage={live.KEEP}"
        except Exception as e:                       # the page keeps showing the saved data
            print(f"live {part} failed: {type(e).__name__}: {e}")
            code, body, cache = 502, {"error": live.reason(e)}, "no-store"
        out = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", cache)
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)
