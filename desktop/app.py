import argparse
import ctypes
from ctypes import wintypes
import functools
import json
import mimetypes
import os
import posixpath
import re
import shutil
import socket
import sys
import threading
import time
import urllib.parse
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import webview

from bible_library import BibleLibrary, OnlineCatalog

mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("video/webm", ".webm")

DEFAULT_PORT = 17820
DEFAULT_LAN_PORT = 17821
MAX_REQUEST_BODY_BYTES = 50 * 1024 * 1024
MAX_VIDEO_UPLOAD_BYTES = 200 * 1024 * 1024
ALLOWED_VIDEO_EXTS = {".mp4": "video/mp4", ".webm": "video/webm"}
APP_TITLE = "Bible Plus"
PROJECTOR_TITLE = "Проєктор — Bible Plus"
STAGE_TITLE = "Суфлер — Bible Plus"

# (is_dark, caption_hex, text_hex, border_hex)
UI_TITLEBAR_THEMES = {
    "dark-midnight": (True, "#111827", "#f1f5f9", "#243044"),
    "dark-graphite": (True, "#18181b", "#f4f4f5", "#2e2e34"),
    "light-day": (False, "#ffffff", "#0f172a", "#cbd5e1"),
    "light-warm": (False, "#fbf9f4", "#1f1b16", "#dfd7c9"),
}

# Dedicated WinDLL instances so pywebview.platforms.winforms argtypes never collide
DWMAPI = None
USER32 = None
KERNEL32 = None
GMEM_MOVEABLE = 0x0002
CF_UNICODETEXT = 13
if sys.platform == "win32":
    DWMAPI = ctypes.WinDLL("dwmapi")
    DWMAPI.DwmSetWindowAttribute.argtypes = [
        wintypes.HWND,
        wintypes.DWORD,
        ctypes.c_void_p,
        wintypes.DWORD,
    ]
    DWMAPI.DwmSetWindowAttribute.restype = ctypes.c_long

    USER32 = ctypes.WinDLL("user32")
    USER32.SetWindowPos.argtypes = [
        wintypes.HWND,
        wintypes.HWND,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        ctypes.c_int,
        wintypes.UINT,
    ]
    USER32.SetWindowPos.restype = wintypes.BOOL
    USER32.ReleaseCapture.argtypes = []
    USER32.ReleaseCapture.restype = wintypes.BOOL
    USER32.SendMessageW.argtypes = [
        wintypes.HWND,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    ]
    USER32.SendMessageW.restype = ctypes.c_ssize_t
    USER32.SetWindowLongPtrW.argtypes = [
        wintypes.HWND,
        ctypes.c_int,
        ctypes.c_void_p,
    ]
    USER32.SetWindowLongPtrW.restype = ctypes.c_void_p
    USER32.CallWindowProcW.argtypes = [
        ctypes.c_void_p,
        wintypes.HWND,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    ]
    USER32.CallWindowProcW.restype = ctypes.c_ssize_t
    USER32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    USER32.ShowWindow.restype = wintypes.BOOL
    USER32.IsZoomed.argtypes = [wintypes.HWND]
    USER32.IsZoomed.restype = wintypes.BOOL
    USER32.GetDpiForWindow.argtypes = [wintypes.HWND]
    USER32.GetDpiForWindow.restype = wintypes.UINT
    USER32.GetSystemMetricsForDpi.argtypes = [ctypes.c_int, wintypes.UINT]
    USER32.GetSystemMetricsForDpi.restype = ctypes.c_int
    USER32.OpenClipboard.argtypes = [wintypes.HWND]
    USER32.OpenClipboard.restype = wintypes.BOOL
    USER32.EmptyClipboard.argtypes = []
    USER32.EmptyClipboard.restype = wintypes.BOOL
    USER32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
    USER32.SetClipboardData.restype = wintypes.HANDLE
    USER32.CloseClipboard.argtypes = []
    USER32.CloseClipboard.restype = wintypes.BOOL

    KERNEL32 = ctypes.WinDLL("kernel32")
    KERNEL32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
    KERNEL32.GlobalAlloc.restype = wintypes.HGLOBAL
    KERNEL32.GlobalLock.argtypes = [wintypes.HGLOBAL]
    KERNEL32.GlobalLock.restype = ctypes.c_void_p
    KERNEL32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
    KERNEL32.GlobalUnlock.restype = wintypes.BOOL
    KERNEL32.GlobalFree.argtypes = [wintypes.HGLOBAL]
    KERNEL32.GlobalFree.restype = wintypes.HGLOBAL

LRESULT = ctypes.c_ssize_t
WNDPROC_TYPE = ctypes.WINFUNCTYPE(
    LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM
)


class NCCALCSIZE_PARAMS(ctypes.Structure):
    _fields_ = [("rgrc", wintypes.RECT * 3), ("lppos", ctypes.c_void_p)]


SWP_FRAMECHANGED = 0x0027  # SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED
GWLP_WNDPROC = -4
WM_SIZE = 0x0005
WM_NCDESTROY = 0x0082
WM_NCCALCSIZE = 0x0083
WM_NCLBUTTONDOWN = 0x00A1
SIZE_RESTORED = 0
SIZE_MAXIMIZED = 2
SW_MAXIMIZE = 3
SW_MINIMIZE = 6
SW_RESTORE = 9
SM_CXSIZEFRAME = 32
SM_CYSIZEFRAME = 33
SM_CXPADDEDBORDER = 92
HTCAPTION = 2

RESIZE_HT_MAP = {
    "left": 10,
    "right": 11,
    "top": 12,
    "top-left": 13,
    "top-right": 14,
    "bottom": 15,
    "bottom-left": 16,
    "bottom-right": 17,
}


def hex_to_colorref(hex_color: str) -> int:
    s = hex_color.lstrip("#")
    r = int(s[0:2], 16)
    g = int(s[2:4], 16)
    b = int(s[4:6], 16)
    return (b << 16) | (g << 8) | r


def _dwm_set_int(hwnd: int, attr: int, value: int) -> int:
    if DWMAPI is None or not hwnd:
        return -1
    val = ctypes.c_int(int(value))
    return int(
        DWMAPI.DwmSetWindowAttribute(
            wintypes.HWND(hwnd),
            wintypes.DWORD(attr),
            ctypes.byref(val),
            wintypes.DWORD(ctypes.sizeof(val)),
        )
    )


def _run_on_ui(form, fn, wait: bool = True):
    if form is None:
        return None
    if not getattr(form, "InvokeRequired", False):
        return fn()
    from System import Action

    result_box = []
    err_box = []

    def wrapper():
        try:
            result_box.append(fn())
        except Exception as exc:
            err_box.append(exc)

    if wait:
        form.Invoke(Action(wrapper))
        if err_box:
            raise err_box[0]
        return result_box[0] if result_box else None
    form.BeginInvoke(Action(wrapper))
    return None


def get_window_hwnd(win, fallback_title: str | None = None) -> int | None:
    if win is not None:
        native = getattr(win, "native", None)
        if native is not None:
            def _read_handle():
                handle = getattr(native, "Handle", None)
                if handle is None:
                    return 0
                for attr in ("ToInt64", "ToInt32"):
                    fn = getattr(handle, attr, None)
                    if callable(fn):
                        val = int(fn())
                        if val:
                            return val
                return 0

            try:
                hwnd = _run_on_ui(native, _read_handle, wait=True)
                if hwnd:
                    return int(hwnd)
            except Exception:
                pass
    if fallback_title and USER32 is not None:
        try:
            hwnd = USER32.FindWindowW(None, fallback_title)
            if hwnd:
                return int(hwnd)
        except Exception:
            pass
    return None


def apply_dwm_titlebar(
    win,
    theme_id: str,
    fallback_title: str | None = None,
    is_frameless: bool = False,
    is_maximized: bool = False,
    cached_hwnd: int | None = None,
    redraw_frame: bool = True,
) -> dict:
    if sys.platform != "win32" or DWMAPI is None:
        return {"ok": False, "reason": "not-win32"}
    is_dark, caption_hex, text_hex, border_hex = UI_TITLEBAR_THEMES.get(
        theme_id, UI_TITLEBAR_THEMES["dark-graphite"]
    )
    hwnd = cached_hwnd or get_window_hwnd(win, fallback_title)
    if not hwnd:
        return {"ok": False, "reason": "no-hwnd"}

    hrs = {}
    try:
        dark_val = 1 if is_dark else 0
        for attr in (20, 19):  # DWMWA_USE_IMMERSIVE_DARK_MODE (Win11 / Win10)
            hrs[f"dark_{attr}"] = _dwm_set_int(hwnd, attr, dark_val)
        if is_frameless:
            # 33: DWMWA_WINDOW_CORNER_PREFERENCE (1 = DONOTROUND, 2 = ROUND)
            hrs["corners_33"] = _dwm_set_int(hwnd, 33, 1 if is_maximized else 2)
            # 34: DWMWA_BORDER_COLOR (0xFFFFFFFE = COLOR_NONE)
            border_val = 0xFFFFFFFE if is_maximized else hex_to_colorref(border_hex)
            hrs["border_34"] = _dwm_set_int(hwnd, 34, border_val)
        else:
            hrs["caption_35"] = _dwm_set_int(hwnd, 35, hex_to_colorref(caption_hex))
            hrs["text_36"] = _dwm_set_int(hwnd, 36, hex_to_colorref(text_hex))

        if redraw_frame and USER32 is not None:
            USER32.SetWindowPos(wintypes.HWND(hwnd), None, 0, 0, 0, 0, SWP_FRAMECHANGED)
        return {"ok": True, "hwnd": int(hwnd), "hr": hrs}
    except Exception as exc:
        return {"ok": False, "error": str(exc), "hr": hrs}


def get_base_dir() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent.parent


def get_app_data_dir() -> Path:
    appdata = os.environ.get("APPDATA")
    base = Path(appdata) if appdata else Path.home()
    new_dir = base / "Bible Plus"
    if not new_dir.exists():
        for old_name in ("BiblePlus", "BibleOnScreen"):
            old_dir = base / old_name
            if old_dir.exists():
                try:
                    shutil.copytree(old_dir, new_dir)
                    break
                except Exception:
                    pass
    new_dir.mkdir(parents=True, exist_ok=True)
    return new_dir


def get_storage_dir() -> Path:
    storage = get_app_data_dir() / "webview_data"
    storage.mkdir(parents=True, exist_ok=True)
    return storage


class PayloadTooLargeError(Exception):
    pass


def _lan_ip_priority(ip: str) -> tuple[int, str]:
    if ip.startswith("192.168."):
        if ip.startswith("192.168.56."):
            return (5, ip)
        return (1, ip)
    if ip.startswith("10."):
        return (2, ip)
    parts = ip.split(".")
    if len(parts) == 4 and parts[0] == "172":
        try:
            second = int(parts[1])
            if 16 <= second <= 31:
                return (3, ip)
        except ValueError:
            pass
    if ip.startswith("100."):
        try:
            second = int(parts[1]) if len(parts) == 4 else -1
            if 64 <= second <= 127:
                return (6, ip)
        except ValueError:
            pass
    if ip.startswith("169.254."):
        return (7, ip)
    return (4, ip)


def get_local_lan_ips() -> list[str]:
    candidates: set[str] = set()
    for target in ("192.0.2.1", "8.8.8.8"):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.connect((target, 80))
            ip = str(sock.getsockname()[0] or "").strip()
            if ip and not ip.startswith("127.") and ip != "0.0.0.0":
                candidates.add(ip)
        except Exception:
            pass
        finally:
            try:
                sock.close()
            except Exception:
                pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = str(info[4][0] or "").strip()
            if ip and not ip.startswith("127.") and ip != "0.0.0.0":
                candidates.add(ip)
    except Exception:
        pass
    try:
        ip = str(socket.gethostbyname(socket.gethostname()) or "").strip()
        if ip and not ip.startswith("127.") and ip != "0.0.0.0":
            candidates.add(ip)
    except Exception:
        pass
    if not candidates:
        return ["127.0.0.1"]
    return sorted(candidates, key=_lan_ip_priority)


def get_local_lan_ip() -> str:
    return get_local_lan_ips()[0]


class LiveBroadcastHub:
    def __init__(self) -> None:
        self._cond = threading.Condition()
        self._version: int = 0
        self._closed: bool = False
        self._live: dict = {
            "reference": "",
            "text": "",
            "verses": [],
            "translation": "",
            "isBlack": False,
            "isCleared": False,
        }
        self._theme: dict = {}
        self._overlay: dict = {"layout": "lower-third"}
        self._stage: dict = {"showNext": True, "showClock": True}

    def is_closed(self) -> bool:
        with self._cond:
            return self._closed

    def get_snapshot(self) -> dict:
        with self._cond:
            return {
                "version": self._version,
                "live": dict(self._live),
                "theme": dict(self._theme),
                "overlay": dict(self._overlay),
                "stage": dict(self._stage),
            }

    def update(
        self,
        live: dict | None = None,
        theme: dict | None = None,
        overlay: dict | None = None,
        stage: dict | None = None,
    ) -> int:
        with self._cond:
            if isinstance(live, dict):
                self._live = dict(live)
            if isinstance(theme, dict):
                clean_theme = dict(theme)
                clean_theme.pop("bgImageDataUrl", None)
                self._theme = clean_theme
            if isinstance(overlay, dict):
                layout = str(overlay.get("layout") or "").strip()
                if layout in ("lower-third", "fullscreen"):
                    self._overlay = {"layout": layout}
            if isinstance(stage, dict):
                next_stage = dict(self._stage)
                if "showNext" in stage:
                    next_stage["showNext"] = bool(stage.get("showNext"))
                if "showClock" in stage:
                    next_stage["showClock"] = bool(stage.get("showClock"))
                self._stage = next_stage
            self._version += 1
            ver = self._version
            self._cond.notify_all()
            return ver

    def wait_for_update(self, last_version: int, timeout: float = 15.0) -> dict | None:
        with self._cond:
            if not self._closed and self._version == last_version:
                self._cond.wait(timeout=timeout)
            if self._closed:
                return None
            if self._version != last_version:
                return {
                    "version": self._version,
                    "live": dict(self._live),
                    "theme": dict(self._theme),
                    "overlay": dict(self._overlay),
                    "stage": dict(self._stage),
                }
            return None

    def close(self) -> None:
        with self._cond:
            self._closed = True
            self._cond.notify_all()


def _serve_sse(handler: SimpleHTTPRequestHandler, hub: LiveBroadcastHub | None) -> None:
    if hub is None:
        handler.send_error(500, "Broadcast hub not initialized")
        return
    handler.send_response(200)
    handler.send_header("Content-Type", "text/event-stream; charset=utf-8")
    handler.send_header("Cache-Control", "no-cache")
    handler.send_header("Connection", "keep-alive")
    handler.send_header("X-Accel-Buffering", "no")
    handler.end_headers()
    try:
        initial = hub.get_snapshot()
        last_ver = initial["version"]
        raw = json.dumps(initial, ensure_ascii=False)
        handler.wfile.write(f"data: {raw}\n\n".encode("utf-8"))
        handler.wfile.flush()

        while not hub.is_closed():
            snap = hub.wait_for_update(last_ver, timeout=15.0)
            if hub.is_closed():
                break
            if snap is not None:
                last_ver = snap["version"]
                raw = json.dumps(snap, ensure_ascii=False)
                handler.wfile.write(f"data: {raw}\n\n".encode("utf-8"))
            else:
                handler.wfile.write(b": keepalive\n\n")
            handler.wfile.flush()
    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
        return


OVERLAY_STATIC_ALLOWLIST = {
    "/overlay.html",
    "/css/fonts.css",
    "/css/projector.css",
    "/css/overlay.css",
    "/js/overlay.js",
    "/stage.html",
    "/css/stage.css",
    "/js/stage.js",
    "/js/syncChannel.js",
    "/js/slideRenderer.js",
    "/js/i18n.js",
}


def get_system_fonts() -> list[str]:
    if sys.platform != "win32":
        return []
    import winreg

    families: set[str] = set()
    reg_paths = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts"),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts"),
    ]
    suffix_re = re.compile(r"\s*\((?:TrueType|OpenType|All res)\)\s*$", re.IGNORECASE)
    weight_re = re.compile(
        r"\s+(?:Bold|Italic|Bold Italic|Regular|Light|Semilight|Semibold|Medium|Black|Thin|ExtraLight|ExtraBold|Condensed|Narrow|Oblique)(?:\s+(?:Italic|Oblique))?\s*$",
        re.IGNORECASE,
    )
    skip_exact = {"Symbol", "Webdings", "Wingdings", "Wingdings 2", "Wingdings 3", "Marlett", "Segoe MDL2 Assets", "Segoe Fluent Icons", "HoloLens MDL2 Assets", "MS Outlook", "Bookshelf Symbol 7", "MT Extra"}
    already_in_dropdown = {"segoe ui", "verdana", "calibri", "georgia"}
    preferred_order = [
        "Arial",
        "Tahoma",
        "Trebuchet MS",
        "Cambria",
        "Palatino Linotype",
        "Times New Roman",
        "Open Sans",
        "Roboto",
        "PT Sans",
        "Century Gothic",
        "Candara",
        "Corbel",
        "Constantia",
        "Garamond",
        "Book Antiqua",
        "Arial Narrow",
    ]

    for hive, subkey in reg_paths:
        try:
            with winreg.OpenKey(hive, subkey) as key:
                count = winreg.QueryInfoKey(key)[1]
                for i in range(count):
                    try:
                        name, _, _ = winreg.EnumValue(key, i)
                    except OSError:
                        continue
                    clean = suffix_re.sub("", str(name or "")).strip()
                    if not clean or clean.startswith("@") or "&" in clean:
                        continue
                    for _ in range(2):
                        nxt = weight_re.sub("", clean).strip()
                        if nxt == clean:
                            break
                        clean = nxt
                    if len(clean) < 2 or clean in skip_exact or clean.lower() in already_in_dropdown:
                        continue
                    families.add(clean)
        except OSError:
            continue

    installed_by_lower = {f.lower(): f for f in families}
    curated: list[str] = []
    for pref in preferred_order:
        match = installed_by_lower.get(pref.lower())
        if match and match not in curated:
            curated.append(match)
        if len(curated) >= 10:
            break
    return curated


def _read_video_meta(bg_dir: Path) -> dict | None:
    meta_path = bg_dir / "current_video.json"
    if not meta_path.exists():
        return None
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception:
        return None
    if not isinstance(meta, dict):
        return None
    ext = str(meta.get("ext") or "").lower()
    if ext not in ALLOWED_VIDEO_EXTS:
        return None
    vid_path = bg_dir / f"current_video{ext}"
    if not vid_path.exists():
        return None
    vid_id = str(meta.get("id") or "current")
    return {
        "id": vid_id,
        "name": str(meta.get("name") or f"video{ext}"),
        "mime": ALLOWED_VIDEO_EXTS[ext],
        "ext": ext,
        "size": int(vid_path.stat().st_size),
        "url": f"/api/background/video?v={urllib.parse.quote(vid_id)}",
        "path": str(vid_path),
    }


class OverlayLanHandler(SimpleHTTPRequestHandler):
    live_hub: LiveBroadcastHub | None = None

    def log_message(self, format, *args):
        pass

    def end_headers(self):
        path = (self.path or "").split("?", 1)[0].lower()
        if path.endswith((".html", ".js", ".css")) or path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _is_allowed_overlay_path(self, raw_path: str) -> bool:
        unquoted = urllib.parse.unquote(raw_path or "")
        if "\x00" in unquoted or "\\" in unquoted:
            return False
        raw_parts = [p for p in unquoted.split("/") if p]
        if ".." in raw_parts:
            return False
        norm = posixpath.normpath(unquoted)
        if not norm.startswith("/"):
            norm = "/" + norm
        if norm.startswith("/fonts/") and norm.lower().endswith((".woff2", ".woff", ".ttf", ".otf")):
            return True
        return norm in OVERLAY_STATIC_ALLOWLIST

    def do_HEAD(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith("/api/") or not self._is_allowed_overlay_path(path):
            return self.send_error(404, "Not found")
        return super().do_HEAD()

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/live":
            if self.live_hub is None:
                return self._send_json(500, {"error": "Broadcast hub not initialized"})
            return self._send_json(200, self.live_hub.get_snapshot())
        if path == "/api/live-stream":
            return _serve_sse(self, self.live_hub)
        if path.startswith("/api/") or not self._is_allowed_overlay_path(path):
            return self.send_error(404, "Not found")
        return super().do_GET()

    def do_POST(self):
        return self.send_error(405, "Method not allowed")

    def do_PATCH(self):
        return self.send_error(405, "Method not allowed")

    def do_DELETE(self):
        return self.send_error(405, "Method not allowed")


class OverlayLanManager:
    def __init__(self, directory: Path, main_port: int, live_hub: LiveBroadcastHub) -> None:
        self._directory = directory
        self._main_port = main_port
        self._live_hub = live_hub
        self._lock = threading.Lock()
        self._server: ThreadingHTTPServer | None = None
        self._last_error: str | None = None

    def _status_unlocked(self) -> dict:
        local_url = f"http://127.0.0.1:{self._main_port}/overlay.html"
        stage_local_url = f"http://127.0.0.1:{self._main_port}/stage.html"
        running = self._server is not None
        if running and self._server is not None:
            ips = get_local_lan_ips()
            ip = ips[0]
            lan_port = int(self._server.server_address[1])
            lan_url = f"http://{ip}:{lan_port}/overlay.html"
            stage_lan_url = f"http://{ip}:{lan_port}/stage.html"
            return {
                "lanEnabled": True,
                "localUrl": local_url,
                "lanUrl": lan_url,
                "stageLocalUrl": stage_local_url,
                "stageLanUrl": stage_lan_url,
                "lanIp": ip,
                "lanIps": ips,
                "lanPort": lan_port,
                "error": self._last_error,
            }
        return {
            "lanEnabled": False,
            "localUrl": local_url,
            "lanUrl": None,
            "stageLocalUrl": stage_local_url,
            "stageLanUrl": None,
            "lanIp": None,
            "lanIps": [],
            "lanPort": None,
            "error": self._last_error,
        }

    def get_status(self) -> dict:
        with self._lock:
            return self._status_unlocked()

    def set_enabled(self, enabled: bool) -> dict:
        with self._lock:
            self._last_error = None
            if enabled:
                if self._server is not None:
                    return self._status_unlocked()

                class BoundOverlayHandler(OverlayLanHandler):
                    pass

                class OverlayHTTPServer(ThreadingHTTPServer):
                    allow_reuse_address = sys.platform != "win32"
                    daemon_threads = True

                BoundOverlayHandler.live_hub = self._live_hub
                handler = functools.partial(BoundOverlayHandler, directory=str(self._directory))
                server = None
                try:
                    server = OverlayHTTPServer(("0.0.0.0", DEFAULT_LAN_PORT), handler)
                except OSError:
                    try:
                        server = OverlayHTTPServer(("0.0.0.0", 0), handler)
                    except OSError as exc:
                        self._last_error = str(exc)
                        return self._status_unlocked()

                self._server = server
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                return self._status_unlocked()

            srv = self._server
            self._server = None

        if srv is not None:
            try:
                srv.shutdown()
            except Exception:
                pass
            try:
                srv.server_close()
            except Exception:
                pass
        return self.get_status()

    def stop(self) -> None:
        self.set_enabled(False)


class QuietStaticHandler(SimpleHTTPRequestHandler):
    library: BibleLibrary | None = None
    catalog: OnlineCatalog | None = None
    live_hub: LiveBroadcastHub | None = None
    lan_manager: OverlayLanManager | None = None

    def log_message(self, format, *args):
        pass

    def end_headers(self):
        path = (self.path or "").split("?", 1)[0].lower()
        if path.endswith((".html", ".js", ".css")) or path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _allowed_hosts(self) -> set[str]:
        port = self.server.server_address[1]
        return {f"127.0.0.1:{port}", f"localhost:{port}"}

    def _check_request_origin(self, require_strict: bool) -> bool:
        allowed = self._allowed_hosts()
        host = (self.headers.get("Host") or "").strip().lower()
        if host and host not in allowed:
            return False

        origin = self.headers.get("Origin")
        if origin is not None:
            origin_clean = origin.strip()
            if origin_clean.lower() == "null":
                return False
            parsed = urllib.parse.urlparse(origin_clean)
            if parsed.scheme.lower() != "http" or parsed.netloc.lower() not in allowed:
                return False
            return True

        if require_strict:
            referer = self.headers.get("Referer")
            if referer is not None:
                parsed_ref = urllib.parse.urlparse(referer.strip())
                if parsed_ref.scheme.lower() != "http" or parsed_ref.netloc.lower() not in allowed:
                    return False
        return True

    def _is_allowed_static_path(self, raw_path: str) -> bool:
        unquoted = urllib.parse.unquote(raw_path or "")
        if "\x00" in unquoted or "\\" in unquoted:
            return False
        raw_parts = [p for p in unquoted.split("/") if p]
        if ".." in raw_parts:
            return False
        norm = posixpath.normpath(unquoted)
        if not norm.startswith("/"):
            norm = "/" + norm
        if norm in ("/", "/index.html", "/projector.html", "/overlay.html", "/stage.html"):
            return True
        if norm.startswith(("/css/", "/js/", "/fonts/")):
            return True
        if not getattr(sys, "frozen", False) and norm.startswith("/tests/"):
            return True
        return False

    def _read_body_bytes(self, max_bytes: int = MAX_REQUEST_BODY_BYTES) -> bytes:
        raw_len = (self.headers.get("Content-Length") or "0").strip()
        try:
            length = int(raw_len)
        except ValueError as exc:
            raise ValueError("Invalid Content-Length") from exc
        if length < 0:
            raise ValueError("Invalid Content-Length")
        if length > max_bytes:
            limit_mb = max(1, max_bytes // (1024 * 1024))
            raise PayloadTooLargeError(f"Request body exceeds {limit_mb} MB limit")
        if length == 0:
            return b""
        return self.rfile.read(length)

    def _serve_video_file(self, vid_path: Path, mime: str) -> None:
        total_size = vid_path.stat().st_size
        range_header = (self.headers.get("Range") or "").strip()
        start = 0
        end = total_size - 1
        status = 200

        if range_header.startswith("bytes="):
            spec = range_header[6:].split(",", 1)[0].strip()
            parts = spec.split("-", 1)
            try:
                if parts[0]:
                    start = int(parts[0])
                    end = int(parts[1]) if len(parts) > 1 and parts[1] else total_size - 1
                elif len(parts) > 1 and parts[1]:
                    suffix_len = int(parts[1])
                    start = max(0, total_size - suffix_len)
                    end = total_size - 1
            except ValueError:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{total_size}")
                self.end_headers()
                return
            if start < 0 or start >= total_size or end < start:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{total_size}")
                self.end_headers()
                return
            end = min(end, total_size - 1)
            status = 206

        length = max(0, end - start + 1)
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{total_size}")
        self.end_headers()
        try:
            with open(vid_path, "rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            return

    def _read_body_json(self) -> dict:
        raw = self._read_body_bytes()
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def do_HEAD(self):
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path
        if not self._check_request_origin(require_strict=False):
            return self.send_error(403, "Forbidden origin")
        if path.startswith("/api/") or not self._is_allowed_static_path(path):
            return self.send_error(404, "Not found")
        return super().do_HEAD()

    def do_GET(self):
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path
        if not self._check_request_origin(require_strict=False):
            if path.startswith("/api/"):
                return self._send_json(403, {"error": "Forbidden origin"})
            return self.send_error(403, "Forbidden origin")
        if not path.startswith("/api/"):
            if not self._is_allowed_static_path(path):
                return self.send_error(404, "Not found")
            return super().do_GET()

        lib = self.library
        cat = self.catalog
        if path == "/api/live":
            if self.live_hub is None:
                return self._send_json(500, {"error": "Broadcast hub not initialized"})
            return self._send_json(200, self.live_hub.get_snapshot())

        if path == "/api/live-stream":
            return _serve_sse(self, self.live_hub)

        if path == "/api/overlay-server":
            if self.lan_manager is None:
                return self._send_json(500, {"error": "Overlay server manager not initialized"})
            return self._send_json(200, self.lan_manager.get_status())

        if lib is None or cat is None:
            return self._send_json(500, {"error": "Library not initialized"})

        try:
            if path == "/api/modules":
                return self._send_json(200, lib.list_modules())

            if path.startswith("/api/modules/"):
                mod_id = urllib.parse.unquote(path[len("/api/modules/"):]).strip("/")
                mod = lib.get_module_payload(mod_id)
                if mod is None:
                    return self._send_json(404, {"error": "Модуль не знайдено."})
                return self._send_json(200, mod)

            if path == "/api/state":
                state_path = lib.app_dir / "state.json"
                with lib._lock:
                    if not state_path.exists():
                        return self._send_json(200, {"state": None})
                    try:
                        loaded = json.loads(state_path.read_text(encoding="utf-8"))
                    except Exception:
                        loaded = None
                return self._send_json(200, {"state": loaded if isinstance(loaded, dict) else None})

            if path == "/api/system-fonts":
                return self._send_json(200, {"fonts": get_system_fonts()})

            if path == "/api/background/video":
                with lib._lock:
                    meta = _read_video_meta(lib.app_dir / "backgrounds")
                if meta is None:
                    return self._send_json(404, {"error": "No video background"})
                return self._serve_video_file(Path(meta["path"]), meta["mime"])

            if path == "/api/background":
                bg_dir = lib.app_dir / "backgrounds"
                bg_path = bg_dir / "current.json"
                with lib._lock:
                    vid_meta = _read_video_meta(bg_dir)
                    loaded = None
                    if bg_path.exists():
                        try:
                            loaded = json.loads(bg_path.read_text(encoding="utf-8"))
                        except Exception:
                            loaded = None
                public_vid = None
                if vid_meta is not None:
                    public_vid = {
                        "id": vid_meta["id"],
                        "name": vid_meta["name"],
                        "mime": vid_meta["mime"],
                        "size": vid_meta["size"],
                        "url": vid_meta["url"],
                    }
                if isinstance(loaded, dict) and str(loaded.get("dataUrl") or "").startswith("data:image/"):
                    resp_obj = {
                        "exists": True,
                        "id": str(loaded.get("id") or "current"),
                        "name": str(loaded.get("name") or "image"),
                        "dataUrl": str(loaded.get("dataUrl") or ""),
                    }
                    if public_vid is not None:
                        resp_obj["video"] = public_vid
                    return self._send_json(200, resp_obj)
                if public_vid is not None:
                    return self._send_json(200, {"exists": False, "video": public_vid})
                return self._send_json(200, {"exists": False})

            if path == "/api/catalog":
                qs = urllib.parse.parse_qs(parsed_url.query)
                force = qs.get("refresh", ["0"])[0] in ("1", "true", "yes")
                return self._send_json(200, cat.list_translations(force_refresh=force))

            if path.startswith("/api/catalog/status/"):
                job_id = urllib.parse.unquote(path[len("/api/catalog/status/"):]).strip("/")
                status = cat.get_job_status(job_id)
                if status is None:
                    return self._send_json(404, {"error": "Завдання не знайдено."})
                return self._send_json(200, status)

            return self._send_json(404, {"error": "Unknown API endpoint"})
        except Exception as exc:
            return self._send_json(500, {"error": str(exc)})

    def do_POST(self):
        if not self._check_request_origin(require_strict=True):
            return self._send_json(403, {"error": "Forbidden origin"})
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path
        if not path.startswith("/api/"):
            return self._send_json(404, {"error": "Not found"})

        lib = self.library
        cat = self.catalog
        if path == "/api/live":
            if self.live_hub is None:
                return self._send_json(500, {"error": "Broadcast hub not initialized"})
            try:
                data = self._read_body_json()
                if not isinstance(data, dict):
                    raise ValueError("Payload must be a JSON object")
                ver = self.live_hub.update(
                    live=data.get("live"),
                    theme=data.get("theme"),
                    overlay=data.get("overlay"),
                    stage=data.get("stage"),
                )
                return self._send_json(200, {"ok": True, "version": ver})
            except PayloadTooLargeError as exc:
                return self._send_json(413, {"error": str(exc)})
            except ValueError as exc:
                return self._send_json(400, {"error": str(exc)})
            except Exception as exc:
                return self._send_json(500, {"error": str(exc)})

        if path == "/api/overlay-server":
            if self.lan_manager is None:
                return self._send_json(500, {"error": "Overlay server manager not initialized"})
            try:
                data = self._read_body_json()
                enabled = bool(data.get("enabled")) if isinstance(data, dict) else False
                return self._send_json(200, self.lan_manager.set_enabled(enabled))
            except PayloadTooLargeError as exc:
                return self._send_json(413, {"error": str(exc)})
            except ValueError as exc:
                return self._send_json(400, {"error": str(exc)})
            except Exception as exc:
                return self._send_json(500, {"error": str(exc)})

        if lib is None or cat is None:
            return self._send_json(500, {"error": "Library not initialized"})

        try:
            if path == "/api/modules/preview":
                raw_name = urllib.parse.unquote(self.headers.get("X-Filename") or "bible.xml")
                strip_markup = (self.headers.get("X-Strip-Markup") or "true").lower() != "false"
                canonical_only = (self.headers.get("X-Canonical-Only") or "true").lower() != "false"
                body = self._read_body_bytes()
                res = lib.preview_upload(
                    raw_name,
                    body,
                    strip_markup=strip_markup,
                    canonical_only=canonical_only,
                )
                return self._send_json(200, res)

            if path == "/api/modules/commit":
                data = self._read_body_json()
                mod = lib.commit_staged(
                    staging_token=str(data.get("stagingToken") or ""),
                    name=data.get("name"),
                    short_name=data.get("shortName"),
                    language=data.get("language"),
                    strip_markup=bool(data.get("stripMarkup", True)),
                    canonical_only=bool(data.get("canonicalOnly", True)),
                    overwrite=bool(data.get("overwrite", True)),
                )
                return self._send_json(200, {"module": mod})

            if path == "/api/modules/rescan":
                preferred_order = None
                try:
                    body = self._read_body_json()
                    if isinstance(body, dict) and isinstance(body.get("orderedIds"), list):
                        preferred_order = [str(x) for x in body["orderedIds"]]
                except Exception:
                    preferred_order = None
                modules = lib.rescan(preferred_order=preferred_order)
                return self._send_json(200, {"modules": modules})

            if path == "/api/modules/reorder":
                data = self._read_body_json()
                ordered_ids = data.get("orderedIds") or []
                modules = lib.reorder_modules([str(x) for x in ordered_ids])
                return self._send_json(200, {"modules": modules})

            if path == "/api/welcome-dismiss":
                lib.dismiss_welcome()
                return self._send_json(200, {"ok": True})

            if path == "/api/open-bibles-folder":
                if sys.platform == "win32":
                    os.startfile(str(lib.bibles_dir))
                return self._send_json(200, {"ok": True, "path": str(lib.bibles_dir)})

            if path == "/api/state":
                data = self._read_body_json()
                if not isinstance(data, dict):
                    raise ValueError("State must be a JSON object")
                state_path = lib.app_dir / "state.json"
                tmp_path = lib.app_dir / "state.tmp"
                with lib._lock:
                    tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                    tmp_path.replace(state_path)
                return self._send_json(200, {"ok": True})

            if path == "/api/background/video":
                raw_name = urllib.parse.unquote(self.headers.get("X-Filename") or "background.mp4")
                safe_name = Path(raw_name).name[:200] or "background.mp4"
                ext = Path(safe_name).suffix.lower()
                if ext not in ALLOWED_VIDEO_EXTS:
                    raise ValueError("Підтримуються лише відеофайли .mp4 або .webm.")
                body = self._read_body_bytes(max_bytes=MAX_VIDEO_UPLOAD_BYTES)
                if not body:
                    raise ValueError("Відеофайл порожній.")
                vid_id = f"vid-{int(time.time() * 1000)}"
                bg_dir = lib.app_dir / "backgrounds"
                target_path = bg_dir / f"current_video{ext}"
                tmp_vid = bg_dir / f"current_video{ext}.tmp"
                meta_path = bg_dir / "current_video.json"
                tmp_meta = bg_dir / "current_video.tmp"
                meta = {
                    "id": vid_id,
                    "name": safe_name,
                    "mime": ALLOWED_VIDEO_EXTS[ext],
                    "ext": ext,
                    "size": len(body),
                }
                with lib._lock:
                    bg_dir.mkdir(parents=True, exist_ok=True)
                    tmp_vid.write_bytes(body)
                    tmp_vid.replace(target_path)
                    for other_ext in ALLOWED_VIDEO_EXTS:
                        if other_ext != ext:
                            other_path = bg_dir / f"current_video{other_ext}"
                            if other_path.exists():
                                try:
                                    other_path.unlink()
                                except OSError:
                                    pass
                    tmp_meta.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
                    tmp_meta.replace(meta_path)
                return self._send_json(200, {
                    "ok": True,
                    "id": vid_id,
                    "name": safe_name,
                    "mime": ALLOWED_VIDEO_EXTS[ext],
                    "size": len(body),
                    "url": f"/api/background/video?v={urllib.parse.quote(vid_id)}",
                })

            if path == "/api/background":
                data = self._read_body_json()
                if not isinstance(data, dict):
                    raise ValueError("Background payload must be a JSON object")
                data_url = data.get("dataUrl")
                if not isinstance(data_url, str) or not data_url.startswith("data:image/"):
                    raise ValueError("Invalid background image dataUrl")
                if len(data_url) > 20_000_000:
                    raise PayloadTooLargeError("Background image exceeds 20 MB limit")
                bg_id = str(data.get("id") or f"bg-{int(time.time() * 1000)}").strip() or "current"
                bg_name = str(data.get("name") or "image").strip()[:200] or "image"
                bg_dir = lib.app_dir / "backgrounds"
                bg_path = bg_dir / "current.json"
                tmp_path = bg_dir / "current.tmp"
                payload = {"id": bg_id, "name": bg_name, "dataUrl": data_url}
                with lib._lock:
                    bg_dir.mkdir(parents=True, exist_ok=True)
                    tmp_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
                    tmp_path.replace(bg_path)
                return self._send_json(200, {"ok": True, "id": bg_id, "name": bg_name})

            if path == "/api/catalog/install":
                data = self._read_body_json()
                job_id = cat.start_install(str(data.get("translationId") or ""))
                return self._send_json(200, {"jobId": job_id})

            return self._send_json(404, {"error": "Unknown API endpoint"})
        except PayloadTooLargeError as exc:
            return self._send_json(413, {"error": str(exc)})
        except ValueError as exc:
            return self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            return self._send_json(500, {"error": str(exc)})

    def do_PATCH(self):
        if not self._check_request_origin(require_strict=True):
            return self._send_json(403, {"error": "Forbidden origin"})
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path
        lib = self.library
        if lib is None:
            return self._send_json(500, {"error": "Library not initialized"})
        if path.startswith("/api/modules/"):
            mod_id = urllib.parse.unquote(path[len("/api/modules/"):]).strip("/")
            try:
                patch = self._read_body_json()
                updated = lib.update_module_meta(mod_id, patch)
                if updated is None:
                    return self._send_json(404, {"error": "Модуль не знайдено."})
                return self._send_json(200, {"module": updated})
            except PayloadTooLargeError as exc:
                return self._send_json(413, {"error": str(exc)})
            except Exception as exc:
                return self._send_json(400, {"error": str(exc)})
        return self._send_json(404, {"error": "Unknown API endpoint"})

    def do_DELETE(self):
        if not self._check_request_origin(require_strict=True):
            return self._send_json(403, {"error": "Forbidden origin"})
        parsed_url = urllib.parse.urlparse(self.path)
        path = parsed_url.path
        lib = self.library
        if lib is None:
            return self._send_json(500, {"error": "Library not initialized"})
        if path == "/api/background/video":
            bg_dir = lib.app_dir / "backgrounds"
            with lib._lock:
                for name in ("current_video.json", "current_video.mp4", "current_video.webm"):
                    p = bg_dir / name
                    try:
                        if p.exists():
                            p.unlink()
                    except OSError:
                        pass
            return self._send_json(200, {"ok": True})
        if path == "/api/background":
            bg_path = lib.app_dir / "backgrounds" / "current.json"
            with lib._lock:
                try:
                    if bg_path.exists():
                        bg_path.unlink()
                except OSError:
                    pass
            return self._send_json(200, {"ok": True})
        if path.startswith("/api/modules/"):
            mod_id = urllib.parse.unquote(path[len("/api/modules/"):]).strip("/")
            ok = lib.delete_module(mod_id)
            if not ok:
                return self._send_json(404, {"error": "Модуль не знайдено."})
            return self._send_json(200, {"ok": True})
        return self._send_json(404, {"error": "Unknown API endpoint"})


def start_static_server(
    directory: Path,
    library: BibleLibrary | None = None,
    catalog: OnlineCatalog | None = None,
) -> tuple[ThreadingHTTPServer, str]:
    class BoundHandler(QuietStaticHandler):
        pass

    class AppHTTPServer(ThreadingHTTPServer):
        # On Windows, SO_REUSEADDR allows a second process to silently shadow the same port
        # while the old process keeps serving requests. Disable it on Windows so a fresh launch
        # immediately falls back to a free port instead of talking to an older server.
        allow_reuse_address = sys.platform != "win32"
        daemon_threads = True

    live_hub = LiveBroadcastHub()
    BoundHandler.library = library
    BoundHandler.catalog = catalog
    BoundHandler.live_hub = live_hub
    handler = functools.partial(BoundHandler, directory=str(directory))
    try:
        server = AppHTTPServer(("127.0.0.1", DEFAULT_PORT), handler)
    except OSError:
        server = AppHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    lan_manager = OverlayLanManager(directory, int(port), live_hub)
    BoundHandler.lan_manager = lan_manager
    server.live_hub = live_hub
    server.lan_manager = lan_manager
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}"


class DesktopApi:
    def __init__(self, base_url: str, icon_path: Path | None):
        self._base_url = base_url
        self._icon_path = icon_path
        self._operator_win = None
        self._operator_hwnd = None
        self._projector_win = None
        self._projector_mode = None
        self._stage_win = None
        self._stage_mode = None
        self._ui_theme = "dark-graphite"
        self._is_maximized = False
        self._wndproc_ref = None
        self._orig_wndproc = None
        self._hooks_initialized = False
        self._lock = threading.Lock()

    def _notify_window_state(self) -> None:
        op = self._operator_win
        if op is None:
            return
        state_js = "true" if self._is_maximized else "false"
        try:
            op.evaluate_js(
                f"window.BibleApp && window.BibleApp.onNativeWindowState && window.BibleApp.onNativeWindowState({{maximized: {state_js}}})"
            )
        except Exception:
            pass

    def init_operator_window_hooks(self) -> None:
        op = self._operator_win
        if op is None or self._hooks_initialized or sys.platform != "win32" or USER32 is None:
            return
        form = getattr(op, "native", None)
        if form is None:
            return
        self._hooks_initialized = True

        def _setup():
            try:
                hwnd = int(form.Handle.ToInt64())
            except Exception:
                hwnd = int(form.Handle.ToInt32())
            self._operator_hwnd = hwnd

            def _wndproc(h, msg, wp, lp):
                if msg == WM_NCCALCSIZE:
                    if wp:
                        if USER32.IsZoomed(h):
                            dpi = int(USER32.GetDpiForWindow(h) or 96)
                            bx = int(USER32.GetSystemMetricsForDpi(SM_CXSIZEFRAME, dpi)) + int(
                                USER32.GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi)
                            )
                            by = int(USER32.GetSystemMetricsForDpi(SM_CYSIZEFRAME, dpi)) + int(
                                USER32.GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi)
                            )
                            params = ctypes.cast(lp, ctypes.POINTER(NCCALCSIZE_PARAMS)).contents
                            params.rgrc[0].left += bx
                            params.rgrc[0].right -= bx
                            params.rgrc[0].top += by
                            params.rgrc[0].bottom -= by
                    return 0

                if msg == WM_SIZE and wp in (SIZE_MAXIMIZED, SIZE_RESTORED):
                    new_max = wp == SIZE_MAXIMIZED
                    if new_max != self._is_maximized:
                        self._is_maximized = new_max
                        apply_dwm_titlebar(
                            op,
                            self._ui_theme,
                            APP_TITLE,
                            is_frameless=True,
                            is_maximized=new_max,
                            cached_hwnd=h,
                            redraw_frame=False,
                        )
                        threading.Thread(target=self._notify_window_state, daemon=True).start()

                orig = self._orig_wndproc
                if msg == WM_NCDESTROY:
                    if orig:
                        USER32.SetWindowLongPtrW(h, GWLP_WNDPROC, orig)
                        self._orig_wndproc = None
                        return USER32.CallWindowProcW(orig, h, msg, wp, lp)
                    return 0

                if orig:
                    return USER32.CallWindowProcW(orig, h, msg, wp, lp)
                return 0

            self._wndproc_ref = WNDPROC_TYPE(_wndproc)
            self._orig_wndproc = USER32.SetWindowLongPtrW(
                wintypes.HWND(hwnd),
                GWLP_WNDPROC,
                ctypes.cast(self._wndproc_ref, ctypes.c_void_p),
            )
            self._is_maximized = bool(USER32.IsZoomed(wintypes.HWND(hwnd)))
            USER32.SetWindowPos(wintypes.HWND(hwnd), None, 0, 0, 0, 0, SWP_FRAMECHANGED)

        try:
            _run_on_ui(form, _setup, wait=True)
        except Exception:
            pass
        apply_dwm_titlebar(
            op,
            self._ui_theme,
            APP_TITLE,
            is_frameless=True,
            is_maximized=self._is_maximized,
            cached_hwnd=self._operator_hwnd,
            redraw_frame=False,
        )
        self._notify_window_state()

    def get_window_state(self) -> dict:
        if sys.platform == "win32" and USER32 is not None and self._operator_hwnd:
            self._is_maximized = bool(USER32.IsZoomed(wintypes.HWND(self._operator_hwnd)))
        return {"maximized": bool(self._is_maximized), "frameless": True}

    def minimize_window(self) -> dict:
        if sys.platform != "win32" or USER32 is None or not self._operator_hwnd:
            return {"ok": False}
        try:
            USER32.ShowWindow(wintypes.HWND(self._operator_hwnd), SW_MINIMIZE)
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def toggle_maximize_window(self) -> dict:
        if sys.platform != "win32" or USER32 is None or not self._operator_hwnd:
            return {"ok": False, "maximized": bool(self._is_maximized)}
        hwnd_w = wintypes.HWND(self._operator_hwnd)
        try:
            if USER32.IsZoomed(hwnd_w):
                USER32.ShowWindow(hwnd_w, SW_RESTORE)
            else:
                USER32.ShowWindow(hwnd_w, SW_MAXIMIZE)
            is_max = bool(USER32.IsZoomed(hwnd_w))
            self._is_maximized = is_max
            return {"ok": True, "maximized": is_max}
        except Exception as exc:
            return {"ok": False, "error": str(exc), "maximized": bool(self._is_maximized)}

    def close_window(self) -> dict:
        op = self._operator_win
        if op is None:
            return {"ok": False}
        try:
            op.destroy()
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def start_window_drag(self) -> dict:
        if sys.platform != "win32" or USER32 is None:
            return {"ok": False}
        op = self._operator_win
        form = getattr(op, "native", None) if op is not None else None
        if form is None:
            return {"ok": False}

        def _do():
            hwnd = self._operator_hwnd or int(form.Handle.ToInt64())
            USER32.ReleaseCapture()
            USER32.SendMessageW(wintypes.HWND(hwnd), WM_NCLBUTTONDOWN, HTCAPTION, 0)

        try:
            _run_on_ui(form, _do, wait=False)
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def start_window_resize(self, edge: str = "") -> dict:
        if sys.platform != "win32" or USER32 is None:
            return {"ok": False}
        if self._operator_hwnd and USER32.IsZoomed(wintypes.HWND(self._operator_hwnd)):
            return {"ok": False}
        ht_code = RESIZE_HT_MAP.get(str(edge or "").strip().lower())
        if not ht_code:
            return {"ok": False}
        op = self._operator_win
        form = getattr(op, "native", None) if op is not None else None
        if form is None:
            return {"ok": False}

        def _do():
            hwnd = self._operator_hwnd or int(form.Handle.ToInt64())
            USER32.ReleaseCapture()
            USER32.SendMessageW(wintypes.HWND(hwnd), WM_NCLBUTTONDOWN, ht_code, 0)

        try:
            _run_on_ui(form, _do, wait=False)
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def set_window_theme(self, theme_id: str = "dark-graphite") -> dict:
        self._ui_theme = str(theme_id or "dark-graphite")
        dwm_res = apply_dwm_titlebar(
            self._operator_win,
            self._ui_theme,
            APP_TITLE,
            is_frameless=True,
            is_maximized=self._is_maximized,
            cached_hwnd=self._operator_hwnd,
        )
        return {"ok": True, "theme": self._ui_theme, "dwm": dwm_res}

    def set_operator_window(self, win) -> None:
        self._operator_win = win

    def get_screens(self) -> list[dict]:
        screens = list(webview.screens)
        result = []
        for i, s in enumerate(screens):
            result.append(
                {
                    "index": i,
                    "width": int(s.width),
                    "height": int(s.height),
                    "x": int(s.x),
                    "y": int(s.y),
                    "label": f"Екран {i + 1} ({s.width}×{s.height})",
                }
            )
        return result

    def _resolve_target(self, mode: str):
        screens = list(webview.screens)
        if not screens:
            return None, False

        mode = str(mode or "auto").strip()
        if mode == "window":
            return screens[0], False

        if mode.startswith("screen:"):
            try:
                idx = int(mode.split(":", 1)[1])
                if 0 <= idx < len(screens):
                    return screens[idx], True
            except ValueError:
                pass

        # Auto: prefer 2nd screen fullscreen; otherwise windowed on primary
        if len(screens) >= 2:
            return screens[1], True
        return screens[0], False

    def _on_projector_closed(self) -> None:
        with self._lock:
            self._projector_win = None
            self._projector_mode = None
        op = self._operator_win
        if op is not None:
            try:
                op.evaluate_js(
                    "window.BibleApp && window.BibleApp.onNativeProjectorClosed && window.BibleApp.onNativeProjectorClosed()"
                )
            except Exception:
                pass

    def open_projector(self, mode: str = "auto") -> dict:
        mode = str(mode or "auto").strip()
        target_screen, use_fs = self._resolve_target(mode)

        with self._lock:
            existing = self._projector_win
            if existing is not None:
                if self._projector_mode == mode:
                    try:
                        existing.restore()
                        existing.show()
                    except Exception:
                        pass
                    return {"ok": True, "alreadyOpen": True, "fullscreen": use_fs}
                else:
                    try:
                        existing.destroy()
                    except Exception:
                        pass
                    self._projector_win = None
                    self._projector_mode = None

        kwargs = {
            "url": f"{self._base_url}/projector.html",
            "js_api": self,
            "width": 1280,
            "height": 720,
            "resizable": True,
            "fullscreen": use_fs,
            "background_color": "#000000",
            "text_select": False,
        }
        if target_screen is not None:
            kwargs["screen"] = target_screen

        win = webview.create_window(PROJECTOR_TITLE, **kwargs)
        win.events.shown += lambda: apply_dwm_titlebar(win, "dark-graphite", PROJECTOR_TITLE)
        win.events.closed += self._on_projector_closed

        with self._lock:
            self._projector_win = win
            self._projector_mode = mode

        return {"ok": True, "alreadyOpen": False, "fullscreen": use_fs}

    def close_projector(self) -> dict:
        with self._lock:
            win = self._projector_win
            self._projector_win = None
            self._projector_mode = None
        if win is not None:
            try:
                win.destroy()
            except Exception:
                pass
        return {"ok": True}

    def toggle_projector_fullscreen(self) -> dict:
        with self._lock:
            win = self._projector_win
        if win is not None:
            try:
                win.toggle_fullscreen()
                return {"ok": True}
            except Exception as e:
                return {"ok": False, "error": str(e)}
        return {"ok": False}

    def _resolve_stage_target(self, mode: str):
        screens = list(webview.screens)
        if not screens:
            return None, False

        mode = str(mode or "auto").strip()
        if mode == "window":
            return screens[0], False

        if mode.startswith("screen:"):
            try:
                idx = int(mode.split(":", 1)[1])
                if 0 <= idx < len(screens):
                    return screens[idx], True
            except ValueError:
                pass

        if len(screens) >= 3:
            return screens[2], True
        if len(screens) >= 2:
            return screens[1], True
        return screens[0], False

    def _on_stage_closed(self) -> None:
        with self._lock:
            self._stage_win = None
            self._stage_mode = None
        op = self._operator_win
        if op is not None:
            try:
                op.evaluate_js(
                    "window.BibleApp && window.BibleApp.onNativeStageClosed && window.BibleApp.onNativeStageClosed()"
                )
            except Exception:
                pass

    def open_stage(self, mode: str = "auto") -> dict:
        mode = str(mode or "auto").strip()
        target_screen, use_fs = self._resolve_stage_target(mode)

        with self._lock:
            existing = self._stage_win
            if existing is not None:
                if self._stage_mode == mode:
                    try:
                        existing.restore()
                        existing.show()
                    except Exception:
                        pass
                    return {"ok": True, "alreadyOpen": True, "fullscreen": use_fs}
                else:
                    try:
                        existing.destroy()
                    except Exception:
                        pass
                    self._stage_win = None
                    self._stage_mode = None

        kwargs = {
            "url": f"{self._base_url}/stage.html",
            "js_api": self,
            "width": 1280,
            "height": 720,
            "resizable": True,
            "fullscreen": use_fs,
            "background_color": "#000000",
            "text_select": False,
        }
        if target_screen is not None:
            kwargs["screen"] = target_screen

        win = webview.create_window(STAGE_TITLE, **kwargs)
        win.events.shown += lambda: apply_dwm_titlebar(win, "dark-graphite", STAGE_TITLE)
        win.events.closed += self._on_stage_closed

        with self._lock:
            self._stage_win = win
            self._stage_mode = mode

        return {"ok": True, "alreadyOpen": False, "fullscreen": use_fs}

    def close_stage(self) -> dict:
        with self._lock:
            win = self._stage_win
            self._stage_win = None
            self._stage_mode = None
        if win is not None:
            try:
                win.destroy()
            except Exception:
                pass
        return {"ok": True}

    def toggle_stage_fullscreen(self) -> dict:
        with self._lock:
            win = self._stage_win
        if win is not None:
            try:
                win.toggle_fullscreen()
                return {"ok": True}
            except Exception as e:
                return {"ok": False, "error": str(e)}
        return {"ok": False}

    def open_overlay_preview(self, url: str = "") -> dict:
        raw_url = str(url or "").strip()
        if not raw_url:
            return {"ok": False}
        parsed = urllib.parse.urlparse(raw_url)
        allowed_hosts = {"127.0.0.1", "localhost"} | set(get_local_lan_ips())
        if (
            parsed.scheme.lower() != "http"
            or parsed.path not in ("/overlay.html", "/stage.html")
            or (parsed.hostname or "").lower() not in allowed_hosts
        ):
            return {"ok": False, "error": "Invalid overlay URL"}
        try:
            webbrowser.open(raw_url)
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def save_json_file(self, default_name: str, json_text: str) -> dict:
        op = self._operator_win
        if op is None:
            return {"saved": False}
        save_type = getattr(getattr(webview, "FileDialog", None), "SAVE", None)
        if save_type is None:
            save_type = getattr(webview, "SAVE_DIALOG", 30)
        try:
            res = op.create_file_dialog(
                save_type,
                save_filename=str(default_name or "bible-plus-config.json"),
                file_types=("JSON файли (*.json)", "Усі файли (*.*)"),
            )
        except Exception as e:
            return {"saved": False, "error": str(e)}

        if not res:
            return {"saved": False}

        target = res[0] if isinstance(res, (list, tuple)) else res
        if not target:
            return {"saved": False}

        Path(str(target)).write_text(str(json_text or ""), encoding="utf-8")
        return {"saved": True, "path": str(target)}

    def copy_to_clipboard(self, text: str) -> dict:
        if sys.platform != "win32" or USER32 is None or KERNEL32 is None:
            return {"ok": False, "reason": "not-win32"}
        data = (str(text or "")).encode("utf-16-le") + b"\x00\x00"
        opened = False
        for _ in range(5):
            if USER32.OpenClipboard(None):
                opened = True
                break
            time.sleep(0.02)
        if not opened:
            return {"ok": False, "error": "OpenClipboard failed"}

        hglobal = None
        try:
            USER32.EmptyClipboard()
            hglobal = KERNEL32.GlobalAlloc(GMEM_MOVEABLE, len(data))
            if not hglobal:
                return {"ok": False, "error": "GlobalAlloc failed"}
            ptr = KERNEL32.GlobalLock(hglobal)
            if not ptr:
                KERNEL32.GlobalFree(hglobal)
                return {"ok": False, "error": "GlobalLock failed"}
            try:
                ctypes.memmove(ptr, data, len(data))
            finally:
                KERNEL32.GlobalUnlock(hglobal)
            handle = USER32.SetClipboardData(CF_UNICODETEXT, hglobal)
            if not handle:
                KERNEL32.GlobalFree(hglobal)
                return {"ok": False, "error": "SetClipboardData failed"}
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}
        finally:
            USER32.CloseClipboard()


def main() -> None:
    parser = argparse.ArgumentParser(description="Bible Plus")
    parser.add_argument("--web", action="store_true", help="Run local HTTP server and open in default browser for UI dev/testing")
    args, _ = parser.parse_known_args()

    base_dir = get_base_dir()
    app_data_dir = get_app_data_dir()
    storage_dir = get_storage_dir()
    icon_path = base_dir / "desktop" / "app.ico"
    if not icon_path.exists():
        icon_path = None

    library = BibleLibrary(app_data_dir, base_dir)
    catalog = OnlineCatalog(library)
    server, base_url = start_static_server(base_dir, library=library, catalog=catalog)

    if args.web:
        url = f"{base_url}/index.html"
        print(f"Bible Plus web dev server: {url}")
        if f":{DEFAULT_PORT}" not in base_url:
            print(f"Note: port {DEFAULT_PORT} is already in use by an older instance; opened fresh port.")
        print("Press Ctrl+C to stop.")
        webbrowser.open(url)
        try:
            while True:
                time.sleep(0.5)
        except KeyboardInterrupt:
            pass
        finally:
            server.live_hub.close()
            server.lan_manager.stop()
            server.shutdown()
        return

    api = DesktopApi(base_url, icon_path)

    operator_win = webview.create_window(
        APP_TITLE,
        url=f"{base_url}/index.html",
        js_api=api,
        width=1280,
        height=780,
        min_size=(1024, 640),
        maximized=True,
        frameless=False,
        easy_drag=False,
        shadow=True,
        background_color="#111113",
        text_select=True,
    )
    api.set_operator_window(operator_win)
    operator_win.events.shown += api.init_operator_window_hooks

    def on_operator_closed() -> None:
        api.close_projector()
        api.close_stage()
        try:
            server.live_hub.close()
        except Exception:
            pass
        try:
            server.lan_manager.stop()
        except Exception:
            pass
        try:
            server.shutdown()
        except Exception:
            pass

    operator_win.events.closed += on_operator_closed

    webview.start(
        gui="edgechromium",
        private_mode=False,
        storage_path=str(storage_dir),
        icon=str(icon_path) if icon_path else None,
    )


if __name__ == "__main__":
    main()
