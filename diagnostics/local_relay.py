"""Loopback-only diagnostic relay for the Crunchyroll playback POC.

Listens on 127.0.0.1:8082. It accepts one fixed playback route and one fixed
Widevine license route, forwards only to official Crunchyroll hosts, and never
logs request bodies or authorization headers. Nothing is written to disk at
runtime. This is a local diagnostic component, not a production service.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler
import base64
import json
import os
import re

HOST = "127.0.0.1"
PORT = 8082
ALLOWED_ORIGINS = {"http://localhost:8080", "http://127.0.0.1:8080"}
PLAYBACK_URL = "https://www.crunchyroll.com/playback/v3/GN7UD1427/web/chrome/play?locale=es-ES"
FIREFOX_PLAYBACK_URL = "https://www.crunchyroll.com/playback/v3/GN7UD1427/web/firefox/play?locale=es-ES"
ANDROIDTV_PLAYBACK_URL = "https://cr-play-service.prd.crunchyrollsvc.com/v3/GN7UD1427/tv/android_tv/play?queue=0"
LICENSE_URL = "https://cr-license-proxy.prd.crunchyrollsvc.com/v1/license/widevine"
ACTIVE_STREAMS_URL = "https://cr-play-service.prd.crunchyrollsvc.com/playback/v1/sessions/streaming"
MAX_BODY = 2 * 1024 * 1024
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0"
ANDROIDTV_UA = "Crunchyroll/ANDROIDTV/3.70.0_22358 (Android 12; en-US; SHIELD Android TV Build/SR1A.220624.014)"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = build_opener(NoRedirect())


def response_keys(raw):
    try:
        value = json.loads(raw.decode("utf-8", "replace"))
        if isinstance(value, dict):
            return list(value.keys())[:40]
        return []
    except Exception:
        return []


def safe_error_codes(raw):
    """Extract only short enum-like error identifiers, never free-form text."""
    try:
        value = json.loads(raw.decode("utf-8", "replace"))
        if not isinstance(value, dict):
            return {}
        return {
            key: item[:80]
            for key in ("error", "reason", "code")
            if isinstance((item := value.get(key)), str)
            and re.fullmatch(r"[A-Za-z0-9_.-]{1,80}", item)
        }
    except Exception:
        return {}


def summarize_sessions(raw):
    """Return counts and field names only; never return stream/device tokens."""
    try:
        value = json.loads(raw.decode("utf-8", "replace"))
        items = value.get("items", []) if isinstance(value, dict) else []
        items = [item for item in items if isinstance(item, dict)] if isinstance(items, list) else []
        episode_fields = ("episodeId", "contentId", "mediaId", "media_id", "id")
        has_episode_field = any(any(key in item for key in episode_fields) for item in items)
        episode_count = 0
        for item in items:
            if any(item.get(key) == "GN7UD1427" for key in episode_fields):
                episode_count += 1
        fields = sorted({key for item in items[:10] for key in item.keys()})[:40]
        return {
            "activeSessionCount": len(items),
            "testEpisodeCount": episode_count if has_episode_field else None,
            "itemFields": fields,
        }
    except Exception:
        return {"activeSessionCount": None, "testEpisodeCount": None, "itemFields": []}


class Handler(BaseHTTPRequestHandler):
    server_version = "LocalPlaybackDiagnostic/1"

    def log_message(self, fmt, *args):
        # Avoid writing paths, tokens, request metadata, or upstream errors.
        pass

    def cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")

    def send_json(self, status, value):
        body = json.dumps(value, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.cors()
        self.send_header("Access-Control-Allow-Credentials", "false")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.headers.get("Origin", "") not in ALLOWED_ORIGINS:
            self.send_error(403)
            return
        self.send_response(204)
        self.cors()
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Cr-Content-Id, X-Cr-Video-Token")
        self.send_header("Access-Control-Max-Age", "60")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def read_body(self):
        size = int(self.headers.get("Content-Length", "0"))
        if size < 0 or size > MAX_BODY:
            raise ValueError("body too large")
        return self.rfile.read(size)

    def do_POST(self):
        if self.headers.get("Origin", "") not in ALLOWED_ORIGINS:
            self.send_json(403, {"error": "origin_not_allowed"})
            return
        try:
            body = self.read_body()
        except Exception:
            self.send_json(413, {"error": "request_too_large"})
            return

        if self.path in ("/playback", "/playback-firefox", "/playback-androidtv"):
            try:
                payload = json.loads(body.decode("utf-8"))
                token = payload.get("token", "")
                if not isinstance(token, str) or not token or any(ord(c) < 33 or ord(c) > 126 for c in token):
                    self.send_json(400, {"error": "invalid_token_format"})
                    return
            except Exception:
                self.send_json(400, {"error": "invalid_request"})
                return
            is_android_tv = self.path == "/playback-androidtv"
            is_firefox = self.path == "/playback-firefox"
            target_url = ANDROIDTV_PLAYBACK_URL if is_android_tv else FIREFOX_PLAYBACK_URL if is_firefox else PLAYBACK_URL
            target_ua = ANDROIDTV_UA if is_android_tv else UA
            req = Request(target_url, method="GET", headers={
                "Authorization": "Bearer " + token,
                "Accept": "application/json",
                "User-Agent": target_ua,
            })
            self.forward(req, include_json=True)
            return

        if self.path == "/sessions":
            try:
                payload = json.loads(body.decode("utf-8"))
                token = payload.get("token", "")
                if not isinstance(token, str) or not token or any(ord(c) < 33 or ord(c) > 126 for c in token):
                    self.send_json(400, {"error": "invalid_token_format"})
                    return
            except Exception:
                self.send_json(400, {"error": "invalid_request"})
                return
            req = Request(ACTIVE_STREAMS_URL, method="GET", headers={
                "Authorization": "Bearer " + token,
                "Accept": "application/json",
                "User-Agent": UA,
            })
            self.forward(req, include_json="sessions")
            return

        if self.path == "/license":
            auth = self.headers.get("Authorization", "")
            content_id = self.headers.get("X-Cr-Content-Id", "")
            video_token = self.headers.get("X-Cr-Video-Token", "")
            if not auth.startswith("Bearer ") or not content_id or not video_token:
                self.send_json(400, {"error": "missing_license_metadata"})
                return
            req = Request(LICENSE_URL, data=body, method="POST", headers={
                "Authorization": auth,
                "Content-Type": "application/octet-stream",
                "Accept": "application/json, application/octet-stream",
                "X-Cr-Content-Id": content_id,
                "X-Cr-Video-Token": video_token,
                "User-Agent": UA,
            })
            self.forward(req, include_json=False)
            return

        self.send_json(404, {"error": "not_found"})

    def forward(self, req, include_json):
        upstream_error_code = ""
        try:
            with OPENER.open(req, timeout=25) as upstream:
                status = upstream.status
                raw = upstream.read(MAX_BODY)
                content_type = upstream.headers.get("Content-Type", "application/octet-stream")
                upstream_error_code = upstream.headers.get("x-cr-error-code", "")
        except HTTPError as error:
            status = error.code
            raw = error.read(MAX_BODY)
            content_type = error.headers.get("Content-Type", "application/octet-stream")
            upstream_error_code = error.headers.get("x-cr-error-code", "")
        except (URLError, TimeoutError, OSError):
            self.send_json(502, {"error": "upstream_unavailable"})
            return
        except Exception:
            self.send_json(502, {"error": "upstream_error"})
            return

        if include_json:
            if status == 200:
                try:
                    data = json.loads(raw.decode("utf-8"))
                    if include_json == "sessions":
                        self.send_json(200, {
                            "upstreamStatus": status,
                            "summary": summarize_sessions(raw),
                        })
                        return
                    self.send_json(200, {"upstreamStatus": status, "data": data})
                except Exception:
                    self.send_json(502, {"upstreamStatus": status, "error": "invalid_upstream_json"})
            else:
                self.send_json(200, {
                    "upstreamStatus": status,
                    "contentType": content_type.split(";", 1)[0],
                    "fields": response_keys(raw),
                    "safeErrorCodes": safe_error_codes(raw),
                    "upstreamErrorCode": upstream_error_code if upstream_error_code.isdigit() else "",
                })
            return

        # Relay a successful DRM license response as opaque bytes. For failures,
        # expose only status and a compact JSON field list to Shaka's caller.
        if status == 200:
            self.send_response(200)
            self.cors()
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        else:
            self.send_json(status, {
                "upstreamStatus": status,
                "contentType": content_type.split(";", 1)[0],
                "fields": response_keys(raw),
                "safeErrorCodes": safe_error_codes(raw),
                "upstreamErrorCode": upstream_error_code if upstream_error_code.isdigit() else "",
            })


if __name__ == "__main__":
    if os.name == "nt":
        # No console output, and no access/request logging in the handler.
        pass
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
