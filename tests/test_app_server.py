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
        for path in ("/", "/index.html", "/projector.html", "/js/operator.js", "/css/operator.css"):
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


if __name__ == "__main__":
    unittest.main()
