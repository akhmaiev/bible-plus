import http.client
import sys
import tempfile
import unittest
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "desktop"))

import app as desktop_app
from bible_library import BibleLibrary, OnlineCatalog


class TestAppServerSecurity(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        tmp_path = Path(self._tmp.name)
        self.lib = BibleLibrary(
            app_dir=tmp_path / "appdata",
            base_dir=ROOT,
        )
        self.cat = OnlineCatalog(self.lib)
        self.server, self.base_url = desktop_app.start_static_server(
            ROOT, library=self.lib, catalog=self.cat
        )
        parsed = urllib.parse.urlparse(self.base_url)
        self.host = parsed.hostname
        self.port = parsed.port

    def tearDown(self):
        self.server.live_hub.close()
        self.server.lan_manager.stop()
        self.server.shutdown()
        self.server.server_close()
        self._tmp.cleanup()

    def _request(self, method: str, path: str, headers: dict | None = None, body: bytes | None = None):
        conn = http.client.HTTPConnection(self.host, self.port, timeout=5)
        try:
            conn.request(method, path, body=body, headers=headers or {})
            resp = conn.getresponse()
            data = resp.read()
            return resp.status, data
        finally:
            conn.close()

    def test_static_whitelist_allows_ui_and_blocks_internal_files(self):
        for path in ("/", "/index.html", "/projector.html", "/overlay.html", "/css/overlay.css", "/js/overlay.js", "/stage.html", "/css/stage.css", "/js/stage.js", "/js/operator.js", "/css/operator.css"):
            status, _ = self._request("GET", path)
            self.assertEqual(status, 200, f"Expected 200 for {path}, got {status}")

        for blocked in (
            "/desktop/app.py",
            "/starter/ua-cuv-2023.zip",
            "/Bible%20Plus.spec",
            "/js/../desktop/app.py",
        ):
            status, _ = self._request("GET", blocked)
            self.assertEqual(status, 404, f"Expected 404 for {blocked}, got {status}")

        head_status, _ = self._request("HEAD", "/desktop/app.py")
        self.assertEqual(head_status, 404)

    def test_origin_enforcement(self):
        status, _ = self._request(
            "POST",
            "/api/welcome-dismiss",
            headers={"Origin": "http://evil.example", "Content-Length": "0"},
        )
        self.assertEqual(status, 403)

        status, _ = self._request(
            "POST",
            "/api/welcome-dismiss",
            headers={"Origin": "null", "Content-Length": "0"},
        )
        self.assertEqual(status, 403)

        status, _ = self._request(
            "DELETE",
            "/api/modules/fake",
            headers={"Origin": "http://evil.example"},
        )
        self.assertEqual(status, 403)

        status, _ = self._request(
            "GET",
            "/api/modules",
            headers={"Origin": "http://evil.example"},
        )
        self.assertEqual(status, 403)

        status, _ = self._request(
            "POST",
            "/api/welcome-dismiss",
            headers={"Origin": self.base_url, "Content-Length": "0"},
        )
        self.assertEqual(status, 200)

    def test_content_length_limit_returns_413(self):
        conn = http.client.HTTPConnection(self.host, self.port, timeout=5)
        try:
            conn.putrequest("POST", "/api/modules/preview")
            conn.putheader("Origin", self.base_url)
            conn.putheader("Content-Length", "60000000")
            conn.endheaders()
            resp = conn.getresponse()
            resp.read()
            self.assertEqual(resp.status, 413)
        finally:
            conn.close()

    def test_state_endpoint_persists_and_enforces_origin(self):
        import json

        status, body = self._request("GET", "/api/state")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"state": None})

        status, _ = self._request(
            "POST",
            "/api/state",
            headers={"Origin": "http://evil.example", "Content-Type": "application/json"},
            body=b'{"activeModuleId":"x"}',
        )
        self.assertEqual(status, 403)

        payload = {"activeModuleId": "ua-cuv-2023", "secondaryModuleId": "ru-synodal-1876"}
        raw = json.dumps(payload).encode("utf-8")
        status, _ = self._request(
            "POST",
            "/api/state",
            headers={"Origin": self.base_url, "Content-Type": "application/json", "Content-Length": str(len(raw))},
            body=raw,
        )
        self.assertEqual(status, 200)

        status, body = self._request("GET", "/api/state")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"state": payload})

    def test_live_broadcast_endpoint_and_origin_enforcement(self):
        import json

        status, body = self._request("GET", "/api/live")
        self.assertEqual(status, 200)
        snap = json.loads(body)
        self.assertEqual(snap["version"], 0)
        self.assertEqual(snap["overlay"]["layout"], "lower-third")

        status, _ = self._request(
            "POST",
            "/api/live",
            headers={"Origin": "http://evil.example", "Content-Type": "application/json"},
            body=b'{"live":{"reference":"John 3:16"}}',
        )
        self.assertEqual(status, 403)

        update_payload = {
            "live": {"reference": "Івана 3:16", "text": "Бо так полюбив Бог світ...", "verses": [], "translation": "CUV", "isBlack": False, "isCleared": False},
            "theme": {"textColor": "#f8fafc", "bgImageDataUrl": "data:image/png;base64,HUGE"},
            "overlay": {"layout": "fullscreen"},
            "stage": {"showNext": False, "showClock": True},
        }
        raw = json.dumps(update_payload).encode("utf-8")
        status, body = self._request(
            "POST",
            "/api/live",
            headers={"Origin": self.base_url, "Content-Type": "application/json", "Content-Length": str(len(raw))},
            body=raw,
        )
        self.assertEqual(status, 200)
        res = json.loads(body)
        self.assertTrue(res["ok"])
        self.assertEqual(res["version"], 1)

        status, body = self._request("GET", "/api/live")
        self.assertEqual(status, 200)
        snap = json.loads(body)
        self.assertEqual(snap["version"], 1)
        self.assertEqual(snap["live"]["reference"], "Івана 3:16")
        self.assertEqual(snap["overlay"]["layout"], "fullscreen")
        self.assertEqual(snap["stage"], {"showNext": False, "showClock": True})
        self.assertNotIn("bgImageDataUrl", snap["theme"])

        conn = http.client.HTTPConnection(self.host, self.port, timeout=5)
        try:
            conn.request("GET", "/api/live-stream")
            resp = conn.getresponse()
            self.assertEqual(resp.status, 200)
            self.assertIn("text/event-stream", resp.getheader("Content-Type") or "")
            first_line = resp.fp.readline().decode("utf-8").strip()
            self.assertTrue(first_line.startswith("data: "))
            sse_snap = json.loads(first_line[len("data: "):])
            self.assertEqual(sse_snap["version"], 1)
            self.assertEqual(sse_snap["live"]["reference"], "Івана 3:16")
        finally:
            conn.close()

    def test_overlay_lan_server_lifecycle_and_read_only_isolation(self):
        import json

        status, body = self._request("GET", "/api/overlay-server")
        self.assertEqual(status, 200)
        info = json.loads(body)
        self.assertFalse(info["lanEnabled"])

        raw = json.dumps({"enabled": True}).encode("utf-8")
        status, body = self._request(
            "POST",
            "/api/overlay-server",
            headers={"Origin": self.base_url, "Content-Type": "application/json", "Content-Length": str(len(raw))},
            body=raw,
        )
        self.assertEqual(status, 200)
        info = json.loads(body)
        self.assertTrue(info["lanEnabled"], f"Failed to start LAN server: {info}")
        self.assertIsInstance(info.get("lanIps"), list)
        self.assertGreaterEqual(len(info["lanIps"]), 1)
        lan_port = int(info["lanPort"])
        self.assertGreater(lan_port, 0)
        self.assertTrue(info["lanUrl"].endswith(f":{lan_port}/overlay.html"))
        self.assertTrue(info["stageLocalUrl"].endswith("/stage.html"))
        self.assertTrue(info["stageLanUrl"].endswith(f":{lan_port}/stage.html"))

        def lan_req(method: str, path: str, body_bytes: bytes | None = None):
            conn = http.client.HTTPConnection("127.0.0.1", lan_port, timeout=5)
            try:
                conn.request(method, path, body=body_bytes)
                resp = conn.getresponse()
                data = resp.read()
                return resp.status, data
            finally:
                conn.close()

        for allowed in (
            "/overlay.html", "/css/fonts.css", "/css/overlay.css", "/css/projector.css", "/js/overlay.js",
            "/stage.html", "/css/stage.css", "/js/stage.js", "/js/syncChannel.js",
            "/js/slideRenderer.js", "/js/i18n.js", "/fonts/inter-cyrillic.woff2", "/api/live",
        ):
            st, _ = lan_req("GET", allowed)
            self.assertEqual(st, 200, f"Expected 200 on LAN for {allowed}, got {st}")

        for blocked in ("/", "/index.html", "/projector.html", "/js/operator.js", "/api/modules", "/api/state", "/api/background"):
            st, _ = lan_req("GET", blocked)
            self.assertEqual(st, 404, f"Expected 404 on LAN for {blocked}, got {st}")

        st, _ = lan_req("POST", "/api/live", b'{"live":{"reference":"hack"}}')
        self.assertEqual(st, 405)

        raw_off = json.dumps({"enabled": False}).encode("utf-8")
        status, body = self._request(
            "POST",
            "/api/overlay-server",
            headers={"Origin": self.base_url, "Content-Type": "application/json", "Content-Length": str(len(raw_off))},
            body=raw_off,
        )
        self.assertEqual(status, 200)
        self.assertFalse(json.loads(body)["lanEnabled"])

    def test_background_endpoint_lifecycle_and_origin_enforcement(self):
        import json

        status, body = self._request("GET", "/api/background")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"exists": False})

        status, _ = self._request(
            "POST",
            "/api/background",
            headers={"Origin": "http://evil.example", "Content-Type": "application/json"},
            body=b'{"id":"x","name":"bg.png","dataUrl":"data:image/png;base64,AA=="}',
        )
        self.assertEqual(status, 403)

        bad_raw = json.dumps({"id": "x", "name": "bad.txt", "dataUrl": "text/plain;abc"}).encode("utf-8")
        status, _ = self._request(
            "POST",
            "/api/background",
            headers={"Origin": self.base_url, "Content-Type": "application/json", "Content-Length": str(len(bad_raw))},
            body=bad_raw,
        )
        self.assertEqual(status, 400)

        payload = {"id": "bg-123", "name": "worship.png", "dataUrl": "data:image/png;base64,iVBORw0KGgo="}
        raw = json.dumps(payload).encode("utf-8")
        status, body = self._request(
            "POST",
            "/api/background",
            headers={"Origin": self.base_url, "Content-Type": "application/json", "Content-Length": str(len(raw))},
            body=raw,
        )
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(body)["ok"])

        status, body = self._request("GET", "/api/background")
        self.assertEqual(status, 200)
        got = json.loads(body)
        self.assertTrue(got["exists"])
        self.assertEqual(got["id"], "bg-123")
        self.assertEqual(got["name"], "worship.png")
        self.assertEqual(got["dataUrl"], payload["dataUrl"])

        status, body = self._request(
            "DELETE",
            "/api/background",
            headers={"Origin": self.base_url},
        )
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(body)["ok"])

        status, body = self._request("GET", "/api/background")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"exists": False})

    def test_video_background_range_streaming_and_system_fonts(self):
        import json

        status, body = self._request("GET", "/api/system-fonts")
        self.assertEqual(status, 200)
        self.assertIsInstance(json.loads(body).get("fonts"), list)

        status, _ = self._request(
            "POST",
            "/api/background/video",
            headers={"Origin": "http://evil.example", "X-Filename": "loop.mp4", "Content-Length": "4"},
            body=b"1234",
        )
        self.assertEqual(status, 403)

        status, _ = self._request(
            "POST",
            "/api/background/video",
            headers={"Origin": self.base_url, "X-Filename": "loop.avi", "Content-Length": "4"},
            body=b"1234",
        )
        self.assertEqual(status, 400)

        fake_mp4 = b"0123456789ABCDEF"
        status, body = self._request(
            "POST",
            "/api/background/video",
            headers={
                "Origin": self.base_url,
                "X-Filename": "worship%20loop.mp4",
                "Content-Type": "video/mp4",
                "Content-Length": str(len(fake_mp4)),
            },
            body=fake_mp4,
        )
        self.assertEqual(status, 200)
        meta = json.loads(body)
        self.assertTrue(meta["ok"])
        self.assertEqual(meta["name"], "worship loop.mp4")

        status, body = self._request("GET", "/api/background")
        self.assertEqual(status, 200)
        bg_info = json.loads(body)
        self.assertIn("video", bg_info)
        self.assertEqual(bg_info["video"]["mime"], "video/mp4")

        conn = http.client.HTTPConnection(self.host, self.port, timeout=5)
        try:
            conn.request("GET", "/api/background/video", headers={"Range": "bytes=2-5"})
            resp = conn.getresponse()
            chunk = resp.read()
            self.assertEqual(resp.status, 206)
            self.assertEqual(resp.getheader("Content-Range"), f"bytes 2-5/{len(fake_mp4)}")
            self.assertEqual(chunk, b"2345")
        finally:
            conn.close()

        status, _ = self._request("DELETE", "/api/background/video", headers={"Origin": self.base_url})
        self.assertEqual(status, 200)
        status, _ = self._request("GET", "/api/background/video")
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
