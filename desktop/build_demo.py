from __future__ import annotations

import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DESKTOP_DIR = BASE_DIR / "desktop"
if str(DESKTOP_DIR) not in sys.path:
    sys.path.insert(0, str(DESKTOP_DIR))

from bible_library import STARTER_MODULES_META, parse_bible_file

STARTER_ORDER = [
    "ua-cuv-2023.zip",
    "ru-synodal-1876.zip",
    "en-kjv-1769.zip",
]

CSS_FILES = [
    "fonts.css",
    "operator.css",
    "projector.css",
    "overlay.css",
    "stage.css",
]

JS_FILES = [
    "booksMeta.js",
    "referenceParser.js",
    "versification.js",
    "bibleStore.js",
    "syncChannel.js",
    "slideRenderer.js",
    "i18n.js",
    "tour.js",
    "operator.js",
    "projector.js",
    "overlay.js",
    "stage.js",
]

CHILD_HTML_FILES = [
    "projector.html",
    "overlay.html",
    "stage.html",
]

BUNDLE_NAME = "Bible Plus Demo"
ENTRY_HTML_NAME = "Bible Plus Demo.html"
ZIP_NAME = "Bible Plus Demo.zip"


def build_catalog_entry(order_idx: int, zip_name: str, meta: dict, parsed: dict) -> dict:
    return {
        "id": meta["id"],
        "filename": parsed.get("extractedFilename", zip_name),
        "name": meta["name"],
        "shortName": meta["shortName"],
        "language": meta["language"],
        "description": parsed.get("description", ""),
        "format": parsed["format"],
        "booksCount": int(parsed["booksCount"]),
        "versesCount": int(parsed["versesCount"]),
        "versification": parsed["versification"],
        "hidden": False,
        "order": order_idx,
        "isStarter": True,
        "onlineSourceId": "",
        "isBuiltin": False,
    }


def write_utf8_bom(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8-sig", newline="\n")


def transform_child_html(html_text: str) -> str:
    inject = '  <script>window.__BIBLE_DEMO__ = { basePath: "" };</script>\n'
    new_text, count = re.subn(
        r'(\s*<script\s+src="js/)',
        lambda m: "\n" + inject + m.group(1),
        html_text,
        count=1,
    )
    if count != 1:
        raise RuntimeError("Could not inject demo config into child HTML")
    return new_text


def transform_index_html(html_text: str) -> str:
    text = html_text.replace('href="css/', 'href="app/css/')
    text = text.replace('src="js/', 'src="app/js/')
    inject = (
        '  <script>window.__BIBLE_DEMO__ = { basePath: "app/" };</script>\n'
        '  <script charset="utf-8" src="app/demo-data/catalog.js"></script>\n'
    )
    anchor = '  <script src="app/js/booksMeta.js"></script>'
    if anchor not in text:
        raise RuntimeError("Could not find booksMeta.js script tag in index.html")
    return text.replace(anchor, inject + anchor, 1)


def build_demo() -> None:
    starter_dir = BASE_DIR / "starter"
    dist_dir = BASE_DIR / "dist"
    out_dir = dist_dir / BUNDLE_NAME
    app_dir = out_dir / "app"
    demo_data_dir = app_dir / "demo-data"
    zip_path = dist_dir / ZIP_NAME

    if out_dir.exists():
        shutil.rmtree(out_dir)
    demo_data_dir.mkdir(parents=True, exist_ok=True)
    (app_dir / "css").mkdir(parents=True, exist_ok=True)
    (app_dir / "js").mkdir(parents=True, exist_ok=True)

    catalog: list[dict] = []
    for idx, zip_name in enumerate(STARTER_ORDER):
        zip_file = starter_dir / zip_name
        if not zip_file.exists():
            raise FileNotFoundError(f"Starter archive missing: {zip_file}")
        meta = STARTER_MODULES_META[zip_name]
        parsed = parse_bible_file(zip_file, strip_markup=True, canonical_only=True)
        entry = build_catalog_entry(idx, zip_name, meta, parsed)
        catalog.append(entry)

        books_json = json.dumps(parsed["books"], ensure_ascii=False, separators=(",", ":"))
        mod_js = f'window.__BIBLE_DEMO_REGISTER__({json.dumps(meta["id"])}, {books_json});\n'
        write_utf8_bom(demo_data_dir / f'{meta["id"]}.js', mod_js)
        print(
            f"  [module] {meta['id']}: {entry['booksCount']} books, "
            f"{entry['versesCount']} verses ({entry['versification']})"
        )

    catalog_json = json.dumps(catalog, ensure_ascii=False, indent=2)
    write_utf8_bom(demo_data_dir / "catalog.js", f"window.__BIBLE_DEMO_CATALOG__ = {catalog_json};\n")

    for css_name in CSS_FILES:
        src = BASE_DIR / "css" / css_name
        shutil.copy2(src, app_dir / "css" / css_name)

    fonts_src_dir = BASE_DIR / "fonts"
    if fonts_src_dir.exists():
        fonts_dst_dir = app_dir / "fonts"
        fonts_dst_dir.mkdir(parents=True, exist_ok=True)
        for font_file in fonts_src_dir.iterdir():
            if font_file.is_file():
                shutil.copy2(font_file, fonts_dst_dir / font_file.name)

    for js_name in JS_FILES:
        src = BASE_DIR / "js" / js_name
        shutil.copy2(src, app_dir / "js" / js_name)

    for child_html in CHILD_HTML_FILES:
        src = BASE_DIR / child_html
        transformed = transform_child_html(src.read_text(encoding="utf-8"))
        write_utf8_bom(app_dir / child_html, transformed)

    index_src = BASE_DIR / "index.html"
    index_html = transform_index_html(index_src.read_text(encoding="utf-8"))
    write_utf8_bom(out_dir / ENTRY_HTML_NAME, index_html)

    readme_text = (
        "Bible Plus — Ознайомча офлайн-версія (демо)\n"
        "===========================================\n\n"
        "1. Повністю розпакуйте архів у будь-яку папку.\n"
        "2. Двічі клікніть по файлу «Bible Plus Demo.html».\n"
        "   (Інтернет, Python або встановлення не потрібні.)\n\n"
        "Поради для macOS:\n"
        "- Найзручніше відкривати в Chrome або Safari.\n"
        "- Якщо Safari блокує відкриття вікна Проєктора, Суфлера чи Тесту трансляції,\n"
        "  дозвольте спливаючі вікна (pop-up) для цієї сторінки або відкрийте в Chrome.\n"
        "- Для повного екрана у вікні Проєктора або Суфлера просто двічі клікніть по ньому.\n"
    )
    write_utf8_bom(out_dir / "README.txt", readme_text)

    if zip_path.exists():
        zip_path.unlink()

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in sorted(out_dir.rglob("*")):
            if not file_path.is_file():
                continue
            rel = file_path.relative_to(dist_dir).as_posix()
            zf.write(file_path, arcname=rel)

    zip_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"\nDemo folder: {out_dir}")
    print(f"Demo ZIP:    {zip_path} ({zip_mb:.2f} MB)")


if __name__ == "__main__":
    build_demo()
