from __future__ import annotations

import contextlib
import html
import io
import json
import os
import re
import shutil
import sqlite3
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape as xml_escape

CANONICAL_BOOK_IDS: list[str] = [
    "GEN", "EXO", "LEV", "NUM", "DEU",
    "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST",
    "JOB", "PSA", "PRO", "ECC", "SNG",
    "ISA", "JER", "LAM", "EZK", "DAN",
    "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL",
    "MAT", "MRK", "LUK", "JHN",
    "ACT",
    "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM",
    "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD",
    "REV",
]

CANONICAL_BOOK_INDEX: dict[str, int] = {bid: idx + 1 for idx, bid in enumerate(CANONICAL_BOOK_IDS)}

DEUTEROCANON_BOOK_IDS: list[str] = [
    "TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE",
    "1MA", "2MA", "3MA", "1ES", "2ES", "MAN", "DAG",
]

DEUTEROCANON_BOOK_INDEX: dict[str, int] = {
    bid: 67 + idx for idx, bid in enumerate(DEUTEROCANON_BOOK_IDS)
}

MYBIBLE_EXTRA_BOOK_MAP: dict[int, str] = {
    165: "2ES",
    170: "TOB",
    180: "JDT",
    192: "ESG",
    270: "WIS",
    280: "SIR",
    315: "LJE",
    320: "BAR",
    462: "1MA",
    464: "2MA",
    466: "3MA",
    468: "1ES",
    790: "MAN",
}

OSIS_EXTRA_BOOK_MAP: dict[str, str] = {
    "Tob": "TOB",
    "Jdt": "JDT",
    "Wis": "WIS",
    "Sir": "SIR",
    "Bar": "BAR",
    "EpJer": "LJE",
    "1Macc": "1MA",
    "2Macc": "2MA",
    "3Macc": "3MA",
    "1Esd": "1ES",
    "2Esd": "2ES",
    "PrMan": "MAN",
    "AddEsth": "ESG",
    "AddDan": "DAG",
    "Sus": "DAG",
    "Bel": "DAG",
    "PrAzar": "DAG",
}

MYBIBLE_BOOK_MAP: dict[int, str] = {
    10: "GEN", 20: "EXO", 30: "LEV", 40: "NUM", 50: "DEU",
    60: "JOS", 70: "JDG", 80: "RUT", 90: "1SA", 100: "2SA",
    110: "1KI", 120: "2KI", 130: "1CH", 140: "2CH", 150: "EZR",
    160: "NEH", 190: "EST", 220: "JOB", 230: "PSA", 240: "PRO",
    250: "ECC", 260: "SNG", 290: "ISA", 300: "JER", 310: "LAM",
    330: "EZK", 340: "DAN", 350: "HOS", 360: "JOL", 370: "AMO",
    380: "OBA", 390: "JON", 400: "MIC", 410: "NAM", 420: "HAB",
    430: "ZEP", 440: "HAG", 450: "ZEC", 460: "MAL",
    470: "MAT", 480: "MRK", 490: "LUK", 500: "JHN", 510: "ACT",
    520: "ROM", 530: "1CO", 540: "2CO", 550: "GAL", 560: "EPH",
    570: "PHP", 580: "COL", 590: "1TH", 600: "2TH", 610: "1TI",
    620: "2TI", 630: "TIT", 640: "PHM", 650: "HEB", 660: "JAS",
    670: "1PE", 680: "2PE", 690: "1JN", 700: "2JN", 710: "3JN",
    720: "JUD", 730: "REV",
}

OSIS_BOOK_MAP: dict[str, str] = {
    "Gen": "GEN", "Exod": "EXO", "Lev": "LEV", "Num": "NUM", "Deut": "DEU",
    "Josh": "JOS", "Judg": "JDG", "Ruth": "RUT", "1Sam": "1SA", "2Sam": "2SA",
    "1Kgs": "1KI", "2Kgs": "2KI", "1Chr": "1CH", "2Chr": "2CH", "Ezra": "EZR",
    "Neh": "NEH", "Esth": "EST", "Job": "JOB", "Ps": "PSA", "Prov": "PRO",
    "Eccl": "ECC", "Song": "SNG", "Isa": "ISA", "Jer": "JER", "Lam": "LAM",
    "Ezek": "EZK", "Dan": "DAN", "Hos": "HOS", "Joel": "JOL", "Amos": "AMO",
    "Obad": "OBA", "Jonah": "JON", "Mic": "MIC", "Nah": "NAM", "Hab": "HAB",
    "Zeph": "ZEP", "Hag": "HAG", "Zech": "ZEC", "Mal": "MAL",
    "Matt": "MAT", "Mark": "MRK", "Luke": "LUK", "John": "JHN", "Acts": "ACT",
    "Rom": "ROM", "1Cor": "1CO", "2Cor": "2CO", "Gal": "GAL", "Eph": "EPH",
    "Phil": "PHP", "Col": "COL", "1Thess": "1TH", "2Thess": "2TH", "1Tim": "1TI",
    "2Tim": "2TI", "Titus": "TIT", "Phlm": "PHM", "Heb": "HEB", "Jas": "JAS",
    "1Pet": "1PE", "2Pet": "2PE", "1John": "1JN", "2John": "2JN", "3John": "3JN",
    "Jude": "JUD", "Rev": "REV",
}

ENGLISH_BOOK_NAMES: dict[str, str] = {
    "GEN": "Genesis", "EXO": "Exodus", "LEV": "Leviticus", "NUM": "Numbers", "DEU": "Deuteronomy",
    "JOS": "Joshua", "JDG": "Judges", "RUT": "Ruth", "1SA": "1 Samuel", "2SA": "2 Samuel",
    "1KI": "1 Kings", "2KI": "2 Kings", "1CH": "1 Chronicles", "2CH": "2 Chronicles", "EZR": "Ezra",
    "NEH": "Nehemiah", "EST": "Esther", "JOB": "Job", "PSA": "Psalms", "PRO": "Proverbs",
    "ECC": "Ecclesiastes", "SNG": "Song of Solomon", "ISA": "Isaiah", "JER": "Jeremiah", "LAM": "Lamentations",
    "EZK": "Ezekiel", "DAN": "Daniel", "HOS": "Hosea", "JOL": "Joel", "AMO": "Amos",
    "OBA": "Obadiah", "JON": "Jonah", "MIC": "Micah", "NAM": "Nahum", "HAB": "Habakkuk",
    "ZEP": "Zephaniah", "HAG": "Haggai", "ZEC": "Zechariah", "MAL": "Malachi",
    "MAT": "Matthew", "MRK": "Mark", "LUK": "Luke", "JHN": "John", "ACT": "Acts",
    "ROM": "Romans", "1CO": "1 Corinthians", "2CO": "2 Corinthians", "GAL": "Galatians", "EPH": "Ephesians",
    "PHP": "Philippians", "COL": "Colossians", "1TH": "1 Thessalonians", "2TH": "2 Thessalonians",
    "1TI": "1 Timothy", "2TI": "2 Timothy", "TIT": "Titus", "PHM": "Philemon", "HEB": "Hebrews",
    "JAS": "James", "1PE": "1 Peter", "2PE": "2 Peter", "1JN": "1 John", "2JN": "2 John",
    "3JN": "3 John", "JUD": "Jude", "REV": "Revelation",
}

OPENSONG_ALIASES: dict[str, str] = {}
for _bid, _bname in ENGLISH_BOOK_NAMES.items():
    OPENSONG_ALIASES[_bid.lower()] = _bid
    OPENSONG_ALIASES[re.sub(r"[^a-z0-9]", "", _bname.lower())] = _bid

LANG_CODE_MAP: dict[str, str] = {
    "uk": "uk", "ukr": "uk", "ukrainian": "uk",
    "ru": "ru", "rus": "ru", "russian": "ru",
    "en": "en", "eng": "en", "english": "en",
    "pl": "pl", "pol": "pl", "polish": "pl",
    "de": "de", "deu": "de", "ger": "de", "german": "de",
    "fr": "fr", "fra": "fr", "fre": "fr", "french": "fr",
    "es": "es", "spa": "es", "spanish": "es",
    "ro": "ro", "ron": "ro", "rum": "ro", "romanian": "ro",
}

SUPPORTED_BIBLE_EXTS = {".xml", ".xmm", ".sqlite3"}
BOLLS_BASE_URL = "https://bolls.life"
STARTER_MODULES_META: dict[str, dict[str, Any]] = {
    "ua-cuv-2023.zip": {
        "id": "ua-cuv-2023",
        "name": "Біблія. Сучасний переклад (УБТ, 2023)",
        "shortName": "УБТ",
        "language": "uk",
        "isStarter": True,
    },
    "ru-synodal-1876.zip": {
        "id": "ru-synodal-1876",
        "name": "Синодальний переклад (1876)",
        "shortName": "Синод.",
        "language": "ru",
        "isStarter": True,
    },
    "en-kjv-1769.zip": {
        "id": "en-kjv-1769",
        "name": "King James Version (1769)",
        "shortName": "KJV",
        "language": "en",
        "isStarter": True,
    },
}

CLEAN_VERSION = 3

_RE_MYBIBLE_STRIP_BLOCKS = re.compile(
    r"<(S|f|x|h|m|n|sup|rf|note)\b[^>]*>.*?</\1>",
    flags=re.IGNORECASE | re.DOTALL,
)
_RE_ANY_TAG = re.compile(r"<[^>]+>")
_RE_FOOTNOTE_GLYPHS = re.compile(r".[\u20dd-\u20e4]+|[\u2460-\u24ff\u2776-\u2793\u2020\u2021]+")
_RE_WHITESPACE = re.compile(r"\s+")
_RE_STRESS_MARKS = re.compile(r"[\u0300\u0301]")


def _strip_ns(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1]
    return tag


def normalize_for_search(text: str) -> str:
    if not text:
        return ""
    cleaned = _RE_STRESS_MARKS.sub("", str(text)).lower()
    cleaned = re.sub(r"[’'`ʼ]", "'", cleaned)
    cleaned = re.sub(r"[«»\"„“—–\-,.!?;:()\[\]{}…]", " ", cleaned)
    return _RE_WHITESPACE.sub(" ", cleaned).strip()


def clean_verse_text(text: str, strip_markup: bool = True) -> str:
    if not text:
        return ""
    s = str(text)
    if strip_markup:
        s = _RE_MYBIBLE_STRIP_BLOCKS.sub(" ", s)
        s = s.replace("<pb/>", " ").replace("<pb />", " ").replace("<br/>", " ").replace("<br>", " ")
        s = _RE_ANY_TAG.sub("", s)
    s = html.unescape(s)
    if strip_markup:
        s = _RE_MYBIBLE_STRIP_BLOCKS.sub(" ", s)
        s = _RE_ANY_TAG.sub("", s)
        s = _RE_FOOTNOTE_GLYPHS.sub("", s)
    return _RE_WHITESPACE.sub(" ", s).strip()


def normalize_lang_code(raw: str) -> str:
    key = str(raw or "").strip().lower()
    if not key:
        return ""
    if key in LANG_CODE_MAP:
        return LANG_CODE_MAP[key]
    if len(key) >= 2 and key[:2] in LANG_CODE_MAP:
        return LANG_CODE_MAP[key[:2]]
    return key[:3] if len(key) > 3 else key


def detect_language(sample_texts: list[str], filename: str = "", declared: str = "") -> str:
    norm = normalize_lang_code(declared)
    if norm:
        return norm

    fname_upper = (filename or "").upper()
    if fname_upper.startswith(("UA ", "UA-", "UA_", "UKR")):
        return "uk"
    if fname_upper.startswith(("RU ", "RU-", "RU_", "RUS")):
        return "ru"
    if fname_upper.startswith(("EN ", "EN-", "EN_", "ENG")):
        return "en"

    joined = " ".join(sample_texts[:40])
    if re.search(r"[іїєґІЇЄҐ]", joined):
        return "uk"
    if re.search(r"[ыэъёЫЭЪЁ]", joined):
        return "ru"
    if re.search(r"[а-яА-Я]", joined):
        return "uk"
    if re.search(r"[a-zA-Z]", joined):
        return "en"
    return "uk"


def suggest_short_name(full_name: str, filename: str = "") -> str:
    src = f"{full_name} {filename}".strip()
    low = src.lower()
    known = [
        ("cuv", "УБТ"),
        ("сучасний переклад", "УБТ"),
        ("огієн", "Огієнко"),
        ("огиен", "Огієнко"),
        ("турконяк", "Турконяк"),
        ("хоменк", "Хоменко"),
        ("куліш", "Куліш"),
        ("гижа", "Гижа"),
        ("деркач", "Деркач"),
        ("сучасною мовою", "УМТ"),
        ("umt", "УМТ"),
        ("синодальн", "Синод."),
        ("новый русский", "НРП"),
        ("нрп", "НРП"),
        ("рбо", "РБО"),
        ("кулаков", "Кулаков"),
        ("king james", "KJV"),
        ("kjv", "KJV"),
        ("berean", "BSB"),
        ("bsb", "BSB"),
        ("world english", "WEB"),
    ]
    for needle, label in known:
        if needle in low:
            return label

    m = re.search(r"\(([A-Za-zА-Яа-яІіЇїЄєҐґ0-9.\- ]{2,14})\)", full_name or "")
    if m:
        candidate = m.group(1).strip()
        if not candidate.isdigit():
            return candidate[:14]

    cleaned = re.sub(r"^(UA|RU|EN)\s*[-_]\s*", "", (full_name or Path(filename).stem).strip(), flags=re.IGNORECASE)
    words = [w for w in re.split(r"[\s._\-]+", cleaned) if w]
    if words:
        return words[0][:14]
    return "Біблія"


def detect_versification(books: list[dict[str, Any]]) -> str:
    for b in books:
        if b.get("id") == "PSA":
            chapters = b.get("chapters") or {}
            ch22 = chapters.get("22") or {}
            ch23 = chapters.get("23") or {}
            if ch22 and ch23 and len(ch22) <= 7 and len(ch23) >= 8:
                return "synodal"
            return "western"
    return "western"


def pick_sample_verse(books: list[dict[str, Any]]) -> dict[str, str]:
    by_id = {b["id"]: b for b in books}
    for bid, ch, vs in (("JHN", "3", "16"), ("GEN", "1", "1"), ("MAT", "5", "3")):
        b = by_id.get(bid)
        if b:
            txt = ((b.get("chapters") or {}).get(ch) or {}).get(vs)
            if txt:
                return {"reference": f"{b['name']} {ch}:{vs}", "text": txt}
    for b in books:
        chapters = b.get("chapters") or {}
        for ch_key in sorted(chapters.keys(), key=lambda x: int(x) if x.isdigit() else 9999):
            ch_obj = chapters[ch_key]
            for v_key in sorted(ch_obj.keys(), key=lambda x: int(x) if x.isdigit() else 9999):
                return {"reference": f"{b['name']} {ch_key}:{v_key}", "text": ch_obj[v_key]}
    return {"reference": "", "text": ""}


def _resolve_extra_book_id(bname: str, fallback_num: int, existing_ids: set[str]) -> str:
    low = re.sub(r"\(неканон\.?\)", "", str(bname or ""), flags=re.IGNORECASE).strip().lower()
    if any(k in low for k in ("товит", "товіт", "tobit", "tob")):
        cand = "TOB"
    elif any(k in low for k in ("юдит", "иудиф", "judith", "jdt")):
        cand = "JDT"
    elif any(k in low for k in ("сирах", "сірах", "sirach", "ecclesiasticus", "sir")):
        cand = "SIR"
    elif any(k in low for k in ("премудр", "мудр", "wisdom", "wis")):
        cand = "WIS"
    elif any(k in low for k in ("лист єрем", "послание иерем", "л. єрем", "letter of jer", "epjer", "lje")):
        cand = "LJE"
    elif any(k in low for k in ("варух", "baruch", "bar")):
        cand = "BAR"
    elif any(k in low for k in ("мак", "macc")):
        if re.search(r"\b(iii|3|3-я|трет)", low):
            cand = "3MA"
        elif re.search(r"\b(ii|2|2-я|друг|втор)", low):
            cand = "2MA"
        else:
            cand = "1MA"
    elif any(k in low for k in ("ездр", "ездр", "esdras", "esd")):
        if re.search(r"\b(iii|3|3-я|трет)", low):
            cand = "2ES"
        elif re.search(r"\b(ii|2|2-я|друг|втор)", low):
            cand = "1ES"
        else:
            cand = "1ES"
    elif any(k in low for k in ("манасі", "манасс", "manasseh", "prman")):
        cand = "MAN"
    elif any(k in low for k in ("додатк", "additions to esther", "addesth")):
        cand = "ESG"
    elif any(k in low for k in ("сусан", "susanna", "вел", "bel", "азар", "azar", "adddan")):
        cand = "DAG"
    else:
        cand = f"DC{fallback_num}"

    if cand not in existing_ids:
        return cand
    suffix = 2
    while f"{cand}_{suffix}" in existing_ids:
        suffix += 1
    return f"{cand}_{suffix}"


def _normalize_books_order(books_dict: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    ordered = list(books_dict.values())

    def _sort_key(b: dict[str, Any]) -> tuple[int, str]:
        bid = str(b.get("id") or "")
        if bid in CANONICAL_BOOK_INDEX:
            return (CANONICAL_BOOK_INDEX[bid], bid)
        base_bid = bid.split("_", 1)[0]
        if base_bid in DEUTEROCANON_BOOK_INDEX:
            return (DEUTEROCANON_BOOK_INDEX[base_bid], bid)
        m = re.match(r"^DC(\d+)", bid)
        if m:
            return (100 + int(m.group(1)), bid)
        return (999, bid)

    ordered.sort(key=_sort_key)
    return ordered


def _parse_mybible_sqlite(path: Path, strip_markup: bool = True, canonical_only: bool = True) -> dict[str, Any]:
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        info: dict[str, str] = {}
        with contextlib.suppress(sqlite3.Error):
            for name, val in con.execute("SELECT name, value FROM info"):
                info[str(name)] = str(val or "")

        book_names: dict[int, str] = {}
        for table in ("books", "books_all"):
            try:
                cols = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
                name_col = "long_name" if "long_name" in cols else ("short_name" if "short_name" in cols else None)
                if name_col:
                    for bnum, bname in con.execute(f"SELECT book_number, {name_col} FROM {table}"):
                        if bnum is not None and bname:
                            book_names[int(bnum)] = str(bname).strip()
                    break
            except sqlite3.Error:
                continue

        books_map: dict[str, dict[str, Any]] = {}
        skipped_book_nums: set[int] = set()
        sample_texts: list[str] = []
        verses_count = 0

        extra_id_by_num: dict[int, str] = {}
        for bnum_raw, ch_raw, v_raw, text_raw in con.execute(
            "SELECT book_number, chapter, verse, text FROM verses ORDER BY book_number, chapter, verse"
        ):
            if bnum_raw is None or ch_raw is None or v_raw is None:
                continue
            bnum = int(bnum_raw)
            bid = MYBIBLE_BOOK_MAP.get(bnum)
            if not bid:
                if canonical_only:
                    skipped_book_nums.add(bnum)
                    continue
                if bnum not in extra_id_by_num:
                    mapped_extra = MYBIBLE_EXTRA_BOOK_MAP.get(bnum)
                    if mapped_extra and mapped_extra not in books_map:
                        extra_id_by_num[bnum] = mapped_extra
                    else:
                        extra_id_by_num[bnum] = _resolve_extra_book_id(
                            book_names.get(bnum, ""),
                            bnum,
                            set(books_map.keys()),
                        )
                bid = extra_id_by_num[bnum]
            cleaned = clean_verse_text(text_raw or "", strip_markup=strip_markup)
            if not cleaned:
                continue
            if bid not in books_map:
                books_map[bid] = {
                    "id": bid,
                    "name": book_names.get(bnum) or ENGLISH_BOOK_NAMES.get(bid, bid),
                    "chapters": {},
                }
            ch_key = str(int(ch_raw))
            v_key = str(int(v_raw))
            books_map[bid]["chapters"].setdefault(ch_key, {})[v_key] = cleaned
            verses_count += 1
            if len(sample_texts) < 40:
                sample_texts.append(cleaned)
    finally:
        con.close()

    books = _normalize_books_order(books_map)
    if not books or verses_count == 0:
        raise ValueError("У MyBible-файлі не знайдено жодного вірша у таблиці verses.")

    full_name = info.get("description") or info.get("detailed_info") or path.stem
    lang = detect_language(sample_texts, path.name, info.get("language", ""))
    short_name = (info.get("abbreviation") or "").strip()[:16] or suggest_short_name(full_name, path.name)

    return {
        "format": "mybible-sqlite3",
        "name": full_name.strip(),
        "shortName": short_name,
        "language": lang,
        "description": info.get("detailed_info", "")[:300],
        "versification": detect_versification(books),
        "booksCount": len(books),
        "versesCount": verses_count,
        "skippedBooks": len(skipped_book_nums),
        "sampleVerse": pick_sample_verse(books),
        "books": books,
    }


def _extract_xml_verse_text(elem: ET.Element, strip_markup: bool = True) -> str:
    if strip_markup:
        parts: list[str] = []

        def _walk(node: ET.Element) -> None:
            tag = _strip_ns(node.tag).lower()
            if tag in ("note", "f", "x", "rf", "strong", "s", "sup"):
                if node.tail:
                    parts.append(node.tail)
                return
            if node.text:
                parts.append(node.text)
            for child in node:
                _walk(child)
            if node.tail and node is not elem:
                parts.append(node.tail)

        _walk(elem)
        return clean_verse_text("".join(parts), strip_markup=True)
    raw = "".join(elem.itertext())
    return clean_verse_text(raw, strip_markup=False)


def _parse_zefania_xml(root: ET.Element, path: Path, strip_markup: bool = True, canonical_only: bool = True) -> dict[str, Any]:
    info_el = root.find("INFORMATION")
    info_title = ""
    info_lang = ""
    info_desc = ""
    if info_el is not None:
        t_el = info_el.find("title")
        l_el = info_el.find("language")
        d_el = info_el.find("description")
        if t_el is not None and t_el.text:
            info_title = t_el.text.strip()
        if l_el is not None and l_el.text:
            info_lang = l_el.text.strip()
        if d_el is not None and d_el.text:
            info_desc = d_el.text.strip()

    books_map: dict[str, dict[str, Any]] = {}
    skipped_books = 0
    verses_count = 0
    sample_texts: list[str] = []

    for b_el in root.findall(".//BIBLEBOOK"):
        bnum_str = b_el.attrib.get("bnumber", "").strip()
        if not bnum_str.isdigit():
            continue
        bnum = int(bnum_str)
        raw_bname = (b_el.attrib.get("bname") or b_el.attrib.get("bsname") or "").strip()
        if 1 <= bnum <= 66:
            bid = CANONICAL_BOOK_IDS[bnum - 1]
            bname = raw_bname or ENGLISH_BOOK_NAMES[bid]
        else:
            if canonical_only:
                skipped_books += 1
                continue
            bid = _resolve_extra_book_id(raw_bname, bnum, set(books_map.keys()))
            bname = raw_bname or bid
        chapters: dict[str, dict[str, str]] = {}

        for c_el in b_el.findall("CHAPTER"):
            cnum_str = c_el.attrib.get("cnumber", "").strip()
            if not cnum_str.isdigit():
                continue
            ch_key = str(int(cnum_str))
            v_dict = chapters.setdefault(ch_key, {})
            for v_el in c_el.findall("VERS"):
                vnum_str = v_el.attrib.get("vnumber", "").strip()
                if not vnum_str.isdigit():
                    continue
                txt = _extract_xml_verse_text(v_el, strip_markup=strip_markup)
                if not txt:
                    continue
                v_dict[str(int(vnum_str))] = txt
                verses_count += 1
                if len(sample_texts) < 40:
                    sample_texts.append(txt)
            if not v_dict:
                chapters.pop(ch_key, None)

        if chapters:
            books_map[bid] = {"id": bid, "name": bname, "chapters": chapters}

    books = _normalize_books_order(books_map)
    if not books or verses_count == 0:
        raise ValueError("У Zefania XML не знайдено книг або віршів.")

    full_name = (root.attrib.get("biblename") or info_title or path.stem).strip()
    return {
        "format": "zefania-xml",
        "name": full_name,
        "shortName": suggest_short_name(full_name, path.name),
        "language": detect_language(sample_texts, path.name, info_lang),
        "description": info_desc[:300],
        "versification": detect_versification(books),
        "booksCount": len(books),
        "versesCount": verses_count,
        "skippedBooks": skipped_books,
        "sampleVerse": pick_sample_verse(books),
        "books": books,
    }


def _resolve_opensong_book_id(name_or_num: str, fallback_index: int) -> str | None:
    raw = (name_or_num or "").strip()
    if raw.isdigit():
        idx = int(raw)
        return CANONICAL_BOOK_IDS[idx - 1] if 1 <= idx <= 66 else None
    key = re.sub(r"[^a-z0-9]", "", raw.lower())
    if key in OPENSONG_ALIASES:
        return OPENSONG_ALIASES[key]
    if 1 <= fallback_index <= 66:
        return CANONICAL_BOOK_IDS[fallback_index - 1]
    return None


def _parse_beblia_or_opensong_xml(root: ET.Element, path: Path, strip_markup: bool = True, canonical_only: bool = True) -> dict[str, Any]:
    books_map: dict[str, dict[str, Any]] = {}
    skipped_books = 0
    verses_count = 0
    sample_texts: list[str] = []

    is_opensong = root.find(".//b") is not None and root.find(".//book") is None
    fmt = "opensong-xml" if is_opensong else "beblia-xml"

    if is_opensong:
        book_nodes = root.findall(".//b")
        for idx, b_el in enumerate(book_nodes, start=1):
            bname = (b_el.attrib.get("n") or "").strip()
            bid = _resolve_opensong_book_id(bname, idx)
            if not bid:
                if canonical_only:
                    skipped_books += 1
                    continue
                bid = _resolve_extra_book_id(bname, idx, set(books_map.keys()))
            chapters: dict[str, dict[str, str]] = {}
            for c_el in b_el.findall("c"):
                cnum = (c_el.attrib.get("n") or "").strip()
                if not cnum.isdigit():
                    continue
                v_dict = chapters.setdefault(str(int(cnum)), {})
                for v_el in c_el.findall("v"):
                    vnum = (v_el.attrib.get("n") or "").strip()
                    if not vnum.isdigit():
                        continue
                    txt = _extract_xml_verse_text(v_el, strip_markup=strip_markup)
                    if txt:
                        v_dict[str(int(vnum))] = txt
                        verses_count += 1
                        if len(sample_texts) < 40:
                            sample_texts.append(txt)
            if chapters:
                books_map[bid] = {"id": bid, "name": bname or ENGLISH_BOOK_NAMES[bid], "chapters": chapters}
    else:
        for b_el in root.findall(".//book"):
            bnum_str = (b_el.attrib.get("number") or "").strip()
            if not bnum_str.isdigit():
                continue
            bnum = int(bnum_str)
            raw_bname = (b_el.attrib.get("name") or "").strip()
            if 1 <= bnum <= 66:
                bid = CANONICAL_BOOK_IDS[bnum - 1]
                bname = raw_bname or ENGLISH_BOOK_NAMES[bid]
            else:
                if canonical_only:
                    skipped_books += 1
                    continue
                bid = _resolve_extra_book_id(raw_bname, bnum, set(books_map.keys()))
                bname = raw_bname or bid
            chapters = {}
            for c_el in b_el.findall("chapter"):
                cnum = (c_el.attrib.get("number") or "").strip()
                if not cnum.isdigit():
                    continue
                v_dict = chapters.setdefault(str(int(cnum)), {})
                for v_el in c_el.findall("verse"):
                    vnum = (v_el.attrib.get("number") or "").strip()
                    if not vnum.isdigit():
                        continue
                    txt = _extract_xml_verse_text(v_el, strip_markup=strip_markup)
                    if txt:
                        v_dict[str(int(vnum))] = txt
                        verses_count += 1
                        if len(sample_texts) < 40:
                            sample_texts.append(txt)
            if chapters:
                books_map[bid] = {"id": bid, "name": bname, "chapters": chapters}

    books = _normalize_books_order(books_map)
    if not books or verses_count == 0:
        raise ValueError("У XML-файлі не знайдено книг або віршів.")

    full_name = (root.attrib.get("translation") or root.attrib.get("name") or path.stem).strip()
    return {
        "format": fmt,
        "name": full_name,
        "shortName": suggest_short_name(full_name, path.name),
        "language": detect_language(sample_texts, path.name, root.attrib.get("language", "")),
        "description": "",
        "versification": detect_versification(books),
        "booksCount": len(books),
        "versesCount": verses_count,
        "skippedBooks": skipped_books,
        "sampleVerse": pick_sample_verse(books),
        "books": books,
    }


def _parse_osis_ref(osis_id: str, include_extra: bool = False) -> tuple[str, int, int] | None:
    first = (osis_id or "").split()[0]
    parts = first.split(".")
    if len(parts) < 3:
        return None
    bid = OSIS_BOOK_MAP.get(parts[0])
    if not bid and include_extra:
        bid = OSIS_EXTRA_BOOK_MAP.get(parts[0])
    if not bid:
        return None
    if not (parts[1].isdigit() and parts[2].isdigit()):
        return None
    return bid, int(parts[1]), int(parts[2])


def _parse_osis_xml(root: ET.Element, path: Path, strip_markup: bool = True, canonical_only: bool = True) -> dict[str, Any]:
    title = ""
    lang = ""
    for el in root.iter():
        t = _strip_ns(el.tag).lower()
        if t == "title" and not title and el.text:
            title = el.text.strip()
        elif t == "language" and not lang and el.text:
            lang = el.text.strip()

    books_map: dict[str, dict[str, Any]] = {}
    book_titles: dict[str, str] = {}
    skipped_books: set[str] = set()
    verses_count = 0
    sample_texts: list[str] = []

    # First pass: collect book titles from <div type="book" osisID="...">
    for el in root.iter():
        if _strip_ns(el.tag).lower() == "div" and el.attrib.get("type") == "book":
            osis_book = el.attrib.get("osisID", "")
            bid = OSIS_BOOK_MAP.get(osis_book) or (None if canonical_only else OSIS_EXTRA_BOOK_MAP.get(osis_book))
            if bid:
                for child in el:
                    if _strip_ns(child.tag).lower() == "title" and child.text:
                        book_titles[bid] = child.text.strip()
                        break

    # Walk tree supporting both container <verse osisID="...">text</verse> and milestone <verse sID="..."/>...<verse eID="..."/>
    active_sid: str | None = None
    active_buf: list[str] = []

    def _add_verse(bid: str, ch: int, vs: int, txt: str) -> None:
        nonlocal verses_count
        cleaned = clean_verse_text(txt, strip_markup=strip_markup)
        if not cleaned:
            return
        if bid not in books_map:
            books_map[bid] = {
                "id": bid,
                "name": book_titles.get(bid) or ENGLISH_BOOK_NAMES.get(bid, bid),
                "chapters": {},
            }
        books_map[bid]["chapters"].setdefault(str(ch), {})[str(vs)] = cleaned
        verses_count += 1
        if len(sample_texts) < 40:
            sample_texts.append(cleaned)

    def _walk_osis(node: ET.Element, in_note: bool = False) -> None:
        nonlocal active_sid, active_buf
        tag = _strip_ns(node.tag).lower()
        now_note = in_note or (strip_markup and tag in ("note", "title"))

        if tag == "verse":
            sid = node.attrib.get("sID")
            eid = node.attrib.get("eID")
            osis_id = node.attrib.get("osisID")
            if sid:
                active_sid = sid
                active_buf = []
            elif eid:
                if active_sid:
                    parsed = _parse_osis_ref(active_sid, include_extra=not canonical_only)
                    if parsed:
                        _add_verse(parsed[0], parsed[1], parsed[2], "".join(active_buf))
                    else:
                        skipped_books.add(active_sid.split(".")[0])
                active_sid = None
                active_buf = []
            elif osis_id:
                parsed = _parse_osis_ref(osis_id, include_extra=not canonical_only)
                if parsed:
                    _add_verse(parsed[0], parsed[1], parsed[2], _extract_xml_verse_text(node, strip_markup=strip_markup))
                else:
                    skipped_books.add(osis_id.split(".")[0])
            if node.tail and active_sid and not in_note:
                active_buf.append(node.tail)
            return

        if not now_note and node.text and active_sid:
            active_buf.append(node.text)
        for child in node:
            _walk_osis(child, now_note)
        if not in_note and node.tail and active_sid:
            active_buf.append(node.tail)

    _walk_osis(root)

    books = _normalize_books_order(books_map)
    if not books or verses_count == 0:
        raise ValueError("У OSIS XML не знайдено жодного вірша.")

    full_name = title or path.stem
    return {
        "format": "osis-xml",
        "name": full_name,
        "shortName": suggest_short_name(full_name, path.name),
        "language": detect_language(sample_texts, path.name, lang),
        "description": "",
        "versification": detect_versification(books),
        "booksCount": len(books),
        "versesCount": verses_count,
        "skippedBooks": len(skipped_books),
        "sampleVerse": pick_sample_verse(books),
        "books": books,
    }


def _parse_raw_bible_file(path: Path, strip_markup: bool = True, canonical_only: bool = True) -> dict[str, Any]:
    with open(path, "rb") as f:
        header = f.read(32)

    if header.startswith(b"SQLite format 3\x00"):
        return _parse_mybible_sqlite(path, strip_markup=strip_markup, canonical_only=canonical_only)

    try:
        tree = ET.parse(path)
    except ET.ParseError as exc:
        raise ValueError(f"Помилка читання XML ({exc}). Перевірте, що файл не пошкоджений.") from exc

    root = tree.getroot()
    root_tag = _strip_ns(root.tag).lower()
    if root_tag == "xmlbible":
        return _parse_zefania_xml(root, path, strip_markup=strip_markup, canonical_only=canonical_only)
    if root_tag == "osis":
        return _parse_osis_xml(root, path, strip_markup=strip_markup, canonical_only=canonical_only)
    if root_tag == "bible":
        return _parse_beblia_or_opensong_xml(root, path, strip_markup=strip_markup, canonical_only=canonical_only)

    raise ValueError(f"Непідтримуваний формат файлу (кореневий тег <{root.tag}>).")


def parse_bible_file(path: Path, strip_markup: bool = True, canonical_only: bool = True) -> dict[str, Any]:
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Файл не знайдено: {p}")

    if p.suffix.lower() == ".zip":
        with tempfile.TemporaryDirectory() as tmp:
            with zipfile.ZipFile(p, "r") as zf:
                members = [
                    m for m in zf.namelist()
                    if not m.endswith("/") and Path(m).suffix.lower() in SUPPORTED_BIBLE_EXTS
                ]
                if not members:
                    raise ValueError("ZIP-архів не містить файлів .xml, .xmm або .SQLite3.")
                extracted = Path(zf.extract(members[0], tmp))
                parsed = _parse_raw_bible_file(extracted, strip_markup=strip_markup, canonical_only=canonical_only)
                parsed["extractedFilename"] = Path(members[0]).name
                return parsed

    return _parse_raw_bible_file(p, strip_markup=strip_markup, canonical_only=canonical_only)


def _slugify(value: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9\-_]+", "-", str(value or "").strip()).strip("-").lower()
    return s or f"bible-{int(time.time())}"


def _sanitize_filename(name: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name).strip(" .")
    return cleaned or f"bible-{int(time.time())}"


class BibleLibrary:
    def __init__(self, app_dir: Path, base_dir: Path):
        self.app_dir = Path(app_dir)
        self.base_dir = Path(base_dir)
        self.bibles_dir = self.app_dir / "bibles"
        self.cache_dir = self.app_dir / "cache"
        self.staging_dir = self.app_dir / "cache" / "_staging"
        self.library_path = self.app_dir / "library.json"
        self.starter_dir = self.base_dir / "starter"
        self._lock = threading.RLock()

        self.bibles_dir.mkdir(parents=True, exist_ok=True)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.staging_dir.mkdir(parents=True, exist_ok=True)

        self._state = self._load_or_init()

    def _default_state(self) -> dict[str, Any]:
        return {"version": 1, "firstRunWelcome": False, "modules": []}

    def _save_state(self) -> None:
        tmp = self.library_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._state, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(self.library_path)

    def _load_or_init(self) -> dict[str, Any]:
        if not self.library_path.exists():
            state = self._default_state()
            self._unpack_starter_pack(state)
            state["firstRunWelcome"] = False
            self._state = state
            self.rescan()
            self._save_state()
            return self._state

        try:
            data = json.loads(self.library_path.read_text(encoding="utf-8"))
            if not isinstance(data, dict) or not isinstance(data.get("modules"), list):
                raise ValueError("Invalid library.json")
            self._state = data
        except Exception:
            self._state = self._default_state()

        self.rescan()
        return self._state

    def _unpack_starter_pack(self, state: dict[str, Any]) -> bool:
        if not self.starter_dir.exists():
            return False
        any_unpacked = False
        for idx, (zip_name, meta) in enumerate(STARTER_MODULES_META.items()):
            zip_path = self.starter_dir / zip_name
            if not zip_path.exists():
                continue
            try:
                with zipfile.ZipFile(zip_path, "r") as zf:
                    members = [m for m in zf.namelist() if not m.endswith("/")]
                    if not members:
                        continue
                    target_name = Path(members[0]).name
                    target_path = self.bibles_dir / target_name
                    if not target_path.exists():
                        with zf.open(members[0]) as src, open(target_path, "wb") as dst:
                            shutil.copyfileobj(src, dst)
                    parsed = parse_bible_file(target_path, strip_markup=True, canonical_only=True)
                    stat = target_path.stat()
                    entry = {
                        "id": meta["id"],
                        "filename": target_name,
                        "name": meta["name"],
                        "shortName": meta["shortName"],
                        "language": meta["language"],
                        "description": parsed.get("description", ""),
                        "format": parsed["format"],
                        "booksCount": parsed["booksCount"],
                        "versesCount": parsed["versesCount"],
                        "versification": parsed["versification"],
                        "hidden": False,
                        "order": idx,
                        "isStarter": True,
                        "stripMarkup": True,
                        "canonicalOnly": True,
                        "cleanVersion": CLEAN_VERSION,
                        "mtime": stat.st_mtime,
                        "size": stat.st_size,
                    }
                    self._build_cache(entry["id"], parsed)
                    state["modules"].append(entry)
                    any_unpacked = True
            except Exception:
                continue
        return any_unpacked

    def _cache_path(self, mod_id: str) -> Path:
        return self.cache_dir / f"{_sanitize_filename(mod_id)}.sqlite3"

    def _build_cache(self, mod_id: str, parsed: dict[str, Any]) -> None:
        cache_file = self._cache_path(mod_id)
        tmp_file = cache_file.with_suffix(".tmp")
        if tmp_file.exists():
            tmp_file.unlink()
        con = sqlite3.connect(str(tmp_file))
        try:
            con.execute("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)")
            con.execute("CREATE TABLE books (ord INTEGER, id TEXT PRIMARY KEY, name TEXT)")
            con.execute("CREATE TABLE verses (book_id TEXT, chapter INTEGER, verse INTEGER, text TEXT)")
            meta_rows = [
                ("id", mod_id),
                ("name", parsed["name"]),
                ("shortName", parsed["shortName"]),
                ("language", parsed["language"]),
                ("format", parsed["format"]),
                ("versification", parsed["versification"]),
            ]
            con.executemany("INSERT INTO meta VALUES (?, ?)", meta_rows)

            book_rows = []
            verse_rows = []
            for ord_idx, book in enumerate(parsed["books"], start=1):
                bid = book["id"]
                book_rows.append((ord_idx, bid, book["name"]))
                for ch_str, ch_obj in book["chapters"].items():
                    ch_num = int(ch_str)
                    for v_str, v_text in ch_obj.items():
                        verse_rows.append((bid, ch_num, int(v_str), v_text))

            con.executemany("INSERT INTO books VALUES (?, ?, ?)", book_rows)
            con.executemany("INSERT INTO verses VALUES (?, ?, ?, ?)", verse_rows)
            con.execute("CREATE INDEX idx_verses ON verses (book_id, chapter, verse)")
            con.commit()
        finally:
            con.close()

        if cache_file.exists():
            cache_file.unlink()
        tmp_file.replace(cache_file)

    def _read_books_from_cache(self, mod_id: str) -> list[dict[str, Any]] | None:
        cache_file = self._cache_path(mod_id)
        if not cache_file.exists():
            return None
        con = sqlite3.connect(f"file:{cache_file}?mode=ro", uri=True)
        try:
            books_list: list[dict[str, Any]] = []
            books_by_id: dict[str, dict[str, Any]] = {}
            for bid, bname in con.execute("SELECT id, name FROM books ORDER BY ord"):
                obj = {"id": bid, "name": bname, "chapters": {}}
                books_list.append(obj)
                books_by_id[bid] = obj
            for bid, ch, vs, txt in con.execute("SELECT book_id, chapter, verse, text FROM verses ORDER BY rowid"):
                b = books_by_id.get(bid)
                if b is not None:
                    b["chapters"].setdefault(str(ch), {})[str(vs)] = txt
            return books_list
        except sqlite3.Error:
            return None
        finally:
            con.close()

    def _make_unique_id(self, base: str, existing_ids: set[str]) -> str:
        slug = _slugify(base)
        if slug not in existing_ids:
            return slug
        i = 2
        while f"{slug}-{i}" in existing_ids:
            i += 1
        return f"{slug}-{i}"

    def _public_entry(self, entry: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": entry["id"],
            "filename": entry.get("filename", ""),
            "name": entry.get("name", entry["id"]),
            "shortName": entry.get("shortName", entry.get("name", entry["id"])[:12]),
            "language": entry.get("language", "uk"),
            "description": entry.get("description", ""),
            "format": entry.get("format", "zefania-xml"),
            "booksCount": int(entry.get("booksCount", 0)),
            "versesCount": int(entry.get("versesCount", 0)),
            "versification": entry.get("versification", "western"),
            "hidden": bool(entry.get("hidden", False)),
            "order": int(entry.get("order", 0)),
            "isStarter": bool(entry.get("isStarter", False)),
            "onlineSourceId": entry.get("onlineSourceId", ""),
            "isBuiltin": False,
        }

    def rescan(self, preferred_order: list[str] | None = None) -> list[dict[str, Any]]:
        with self._lock:
            disk_files = {
                p.name: p
                for p in sorted(self.bibles_dir.iterdir(), key=lambda x: x.name.lower())
                if p.is_file() and p.suffix.lower() in SUPPORTED_BIBLE_EXTS
            }

            kept: list[tuple[int, dict[str, Any]]] = []
            seen_filenames: set[str] = set()
            existing_ids: set[str] = set()

            for prev_idx, entry in enumerate(self._state.get("modules", [])):
                fname = entry.get("filename", "")
                p = disk_files.get(fname)
                if p is None:
                    cpath = self._cache_path(entry["id"])
                    with contextlib.suppress(OSError):
                        if cpath.exists():
                            cpath.unlink()
                    continue

                stat = p.stat()
                seen_filenames.add(fname)
                existing_ids.add(entry["id"])
                cache_missing = not self._cache_path(entry["id"]).exists()
                changed = (
                    abs(float(entry.get("mtime", 0)) - stat.st_mtime) > 0.001
                    or int(entry.get("size", 0)) != stat.st_size
                )
                stale_clean = int(entry.get("cleanVersion", 1)) < CLEAN_VERSION
                if changed or cache_missing or stale_clean:
                    try:
                        parsed = parse_bible_file(
                            p,
                            strip_markup=bool(entry.get("stripMarkup", True)),
                            canonical_only=bool(entry.get("canonicalOnly", True)),
                        )
                        entry["format"] = parsed["format"]
                        entry["booksCount"] = parsed["booksCount"]
                        entry["versesCount"] = parsed["versesCount"]
                        entry["versification"] = parsed["versification"]
                        entry["mtime"] = stat.st_mtime
                        entry["size"] = stat.st_size
                        entry["cleanVersion"] = CLEAN_VERSION
                        self._build_cache(entry["id"], parsed)
                    except Exception:
                        continue
                kept.append((prev_idx, entry))

            if preferred_order:
                order_map = {str(mid): idx for idx, mid in enumerate(preferred_order)}
                base_tail = len(order_map)
                kept.sort(
                    key=lambda item: (
                        order_map[item[1]["id"]]
                        if item[1]["id"] in order_map
                        else base_tail + int(item[1].get("order", item[0])),
                        item[0],
                    )
                )
            else:
                kept.sort(key=lambda item: (int(item[1].get("order", item[0])), item[0]))

            ordered_entries = [entry for _, entry in kept]
            for fname, p in disk_files.items():
                if fname in seen_filenames:
                    continue
                try:
                    parsed = parse_bible_file(p, strip_markup=True, canonical_only=True)
                    mod_id = self._make_unique_id(p.stem, existing_ids)
                    existing_ids.add(mod_id)
                    stat = p.stat()
                    entry = {
                        "id": mod_id,
                        "filename": fname,
                        "name": parsed["name"],
                        "shortName": parsed["shortName"],
                        "language": parsed["language"],
                        "description": parsed.get("description", ""),
                        "format": parsed["format"],
                        "booksCount": parsed["booksCount"],
                        "versesCount": parsed["versesCount"],
                        "versification": parsed["versification"],
                        "hidden": False,
                        "order": len(ordered_entries),
                        "isStarter": False,
                        "stripMarkup": True,
                        "canonicalOnly": True,
                        "cleanVersion": CLEAN_VERSION,
                        "mtime": stat.st_mtime,
                        "size": stat.st_size,
                    }
                    self._build_cache(mod_id, parsed)
                    ordered_entries.append(entry)
                except Exception:
                    continue

            for idx, entry in enumerate(ordered_entries):
                entry["order"] = idx

            self._state["modules"] = ordered_entries
            self._save_state()
            return [self._public_entry(e) for e in ordered_entries]

    def list_modules(self) -> dict[str, Any]:
        with self._lock:
            return {
                "modules": [self._public_entry(e) for e in self._state.get("modules", [])],
                "firstRunWelcome": bool(self._state.get("firstRunWelcome", False)),
                "biblesDir": str(self.bibles_dir),
            }

    def get_module_payload(self, mod_id: str) -> dict[str, Any] | None:
        with self._lock:
            entry = next((e for e in self._state.get("modules", []) if e["id"] == mod_id), None)
            if entry is None:
                return None
            books = self._read_books_from_cache(mod_id)
            if books is None:
                src = self.bibles_dir / entry["filename"]
                if not src.exists():
                    return None
                parsed = parse_bible_file(
                    src,
                    strip_markup=bool(entry.get("stripMarkup", True)),
                    canonical_only=bool(entry.get("canonicalOnly", True)),
                )
                self._build_cache(mod_id, parsed)
                books = parsed["books"]
            payload = self._public_entry(entry)
            payload["books"] = books
            return payload

    def update_module_meta(self, mod_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            entry = next((e for e in self._state.get("modules", []) if e["id"] == mod_id), None)
            if entry is None:
                return None
            if "name" in patch and str(patch["name"]).strip():
                entry["name"] = str(patch["name"]).strip()[:120]
            if "shortName" in patch:
                val = str(patch["shortName"]).strip()[:24]
                if val:
                    entry["shortName"] = val
            if "language" in patch and str(patch["language"]).strip():
                entry["language"] = normalize_lang_code(str(patch["language"]))
            if "hidden" in patch:
                entry["hidden"] = bool(patch["hidden"])
            if "order" in patch:
                entry["order"] = int(patch["order"])
            self._save_state()
            return self._public_entry(entry)

    def reorder_modules(self, ordered_ids: list[str]) -> list[dict[str, Any]]:
        with self._lock:
            order_map = {str(mid): idx for idx, mid in enumerate(ordered_ids or [])}
            base_tail = len(order_map)
            current = self._state.get("modules", [])
            for idx, entry in enumerate(current):
                if entry["id"] in order_map:
                    entry["order"] = order_map[entry["id"]]
                else:
                    entry["order"] = base_tail + idx
            current.sort(key=lambda e: int(e.get("order", 0)))
            for idx, entry in enumerate(current):
                entry["order"] = idx
            self._state["modules"] = current
            self._save_state()
            return [self._public_entry(e) for e in current]

    def delete_module(self, mod_id: str) -> bool:
        with self._lock:
            idx = next((i for i, e in enumerate(self._state.get("modules", [])) if e["id"] == mod_id), -1)
            if idx == -1:
                return False
            entry = self._state["modules"].pop(idx)
            src = self.bibles_dir / entry.get("filename", "")
            cpath = self._cache_path(mod_id)
            with contextlib.suppress(OSError):
                if src.exists():
                    src.unlink()
            with contextlib.suppress(OSError):
                if cpath.exists():
                    cpath.unlink()
            self._save_state()
            return True

    def dismiss_welcome(self) -> None:
        with self._lock:
            self._state["firstRunWelcome"] = False
            self._save_state()

    def _cleanup_old_staging(self) -> None:
        now = time.time()
        for item in self.staging_dir.iterdir():
            with contextlib.suppress(OSError):
                if now - item.stat().st_mtime > 3600:
                    if item.is_dir():
                        shutil.rmtree(item, ignore_errors=True)
                    else:
                        item.unlink()

    def preview_upload(
        self,
        filename: str,
        raw_bytes: bytes,
        strip_markup: bool = True,
        canonical_only: bool = True,
    ) -> dict[str, Any]:
        if not raw_bytes:
            raise ValueError("Файл порожній.")
        self._cleanup_old_staging()

        token = uuid.uuid4().hex[:16]
        slot_dir = self.staging_dir / token
        slot_dir.mkdir(parents=True, exist_ok=True)
        safe_name = _sanitize_filename(Path(filename or "bible.xml").name)
        upload_path = slot_dir / safe_name
        upload_path.write_bytes(raw_bytes)

        try:
            parsed = parse_bible_file(upload_path, strip_markup=strip_markup, canonical_only=canonical_only)
        except Exception:
            shutil.rmtree(slot_dir, ignore_errors=True)
            raise

        target_filename = _sanitize_filename(parsed.get("extractedFilename") or safe_name)
        if Path(target_filename).suffix.lower() not in SUPPORTED_BIBLE_EXTS:
            target_filename = f"{Path(target_filename).stem}.xml"

        with self._lock:
            conflict = any(e.get("filename", "").lower() == target_filename.lower() for e in self._state["modules"])

        return {
            "stagingToken": token,
            "filename": target_filename,
            "format": parsed["format"],
            "name": parsed["name"],
            "shortName": parsed["shortName"],
            "language": parsed["language"],
            "booksCount": parsed["booksCount"],
            "versesCount": parsed["versesCount"],
            "skippedBooks": parsed.get("skippedBooks", 0),
            "versification": parsed["versification"],
            "sampleVerse": parsed["sampleVerse"],
            "conflict": conflict,
        }

    def commit_staged(
        self,
        staging_token: str,
        name: str | None = None,
        short_name: str | None = None,
        language: str | None = None,
        strip_markup: bool = True,
        canonical_only: bool = True,
        overwrite: bool = True,
        online_source_id: str = "",
    ) -> dict[str, Any]:
        slot_dir = self.staging_dir / _sanitize_filename(staging_token)
        if not slot_dir.exists():
            raise ValueError("Час очікування імпорту вичерпано. Виберіть файл ще раз.")

        files = [p for p in slot_dir.iterdir() if p.is_file()]
        if not files:
            shutil.rmtree(slot_dir, ignore_errors=True)
            raise ValueError("Тимчасовий файл імпорту не знайдено.")

        src_file = files[0]
        try:
            if src_file.suffix.lower() == ".zip":
                with zipfile.ZipFile(src_file, "r") as zf:
                    members = [
                        m for m in zf.namelist()
                        if not m.endswith("/") and Path(m).suffix.lower() in SUPPORTED_BIBLE_EXTS
                    ]
                    if not members:
                        raise ValueError("ZIP-архів не містить підтримуваного файлу.")
                    extracted_path = Path(zf.extract(members[0], slot_dir))
                    raw_target_name = _sanitize_filename(Path(members[0]).name)
            else:
                extracted_path = src_file
                raw_target_name = _sanitize_filename(src_file.name)

            parsed = parse_bible_file(extracted_path, strip_markup=strip_markup, canonical_only=canonical_only)

            with self._lock:
                existing_by_file = next(
                    (e for e in self._state["modules"] if e.get("filename", "").lower() == raw_target_name.lower()),
                    None,
                )
                if existing_by_file and not overwrite:
                    stem = Path(raw_target_name).stem
                    ext = Path(raw_target_name).suffix
                    idx = 2
                    while (self.bibles_dir / f"{stem}_{idx}{ext}").exists():
                        idx += 1
                    raw_target_name = f"{stem}_{idx}{ext}"
                    existing_by_file = None

                dest_path = self.bibles_dir / raw_target_name
                shutil.copy2(extracted_path, dest_path)
                stat = dest_path.stat()

                final_name = (name or "").strip() or parsed["name"]
                final_short = (short_name or "").strip() or parsed["shortName"]
                final_lang = normalize_lang_code(language or "") or parsed["language"]

                if existing_by_file:
                    mod_id = existing_by_file["id"]
                    existing_by_file.update({
                        "name": final_name,
                        "shortName": final_short,
                        "language": final_lang,
                        "description": parsed.get("description", ""),
                        "format": parsed["format"],
                        "booksCount": parsed["booksCount"],
                        "versesCount": parsed["versesCount"],
                        "versification": parsed["versification"],
                        "stripMarkup": bool(strip_markup),
                        "canonicalOnly": bool(canonical_only),
                        "cleanVersion": CLEAN_VERSION,
                        "mtime": stat.st_mtime,
                        "size": stat.st_size,
                    })
                    if online_source_id:
                        existing_by_file["onlineSourceId"] = online_source_id
                    entry = existing_by_file
                else:
                    existing_ids = {e["id"] for e in self._state["modules"]}
                    mod_id = self._make_unique_id(Path(raw_target_name).stem, existing_ids)
                    next_order = max((int(e.get("order", 0)) for e in self._state["modules"]), default=-1) + 1
                    entry = {
                        "id": mod_id,
                        "filename": raw_target_name,
                        "name": final_name,
                        "shortName": final_short,
                        "language": final_lang,
                        "description": parsed.get("description", ""),
                        "format": parsed["format"],
                        "booksCount": parsed["booksCount"],
                        "versesCount": parsed["versesCount"],
                        "versification": parsed["versification"],
                        "hidden": False,
                        "order": next_order,
                        "isStarter": False,
                        "stripMarkup": bool(strip_markup),
                        "canonicalOnly": bool(canonical_only),
                        "cleanVersion": CLEAN_VERSION,
                        "onlineSourceId": online_source_id,
                        "mtime": stat.st_mtime,
                        "size": stat.st_size,
                    }
                    self._state["modules"].append(entry)

                self._state["firstRunWelcome"] = False
                self._build_cache(mod_id, parsed)
                self._save_state()
                return self._public_entry(entry)
        finally:
            shutil.rmtree(slot_dir, ignore_errors=True)

    def register_generated_xml(
        self,
        filename: str,
        xml_text: str,
        name: str,
        short_name: str,
        language: str,
        online_source_id: str = "",
    ) -> dict[str, Any]:
        safe_name = _sanitize_filename(filename)
        if not safe_name.lower().endswith(".xml"):
            safe_name += ".xml"
        dest_path = self.bibles_dir / safe_name
        dest_path.write_text(xml_text, encoding="utf-8")
        parsed = parse_bible_file(dest_path, strip_markup=True, canonical_only=True)
        stat = dest_path.stat()

        with self._lock:
            existing = next(
                (e for e in self._state["modules"] if e.get("filename", "").lower() == safe_name.lower()),
                None,
            )
            if existing:
                mod_id = existing["id"]
                existing.update({
                    "name": name,
                    "shortName": short_name,
                    "language": normalize_lang_code(language) or parsed["language"],
                    "format": "zefania-xml",
                    "booksCount": parsed["booksCount"],
                    "versesCount": parsed["versesCount"],
                    "versification": parsed["versification"],
                    "onlineSourceId": online_source_id,
                    "cleanVersion": CLEAN_VERSION,
                    "mtime": stat.st_mtime,
                    "size": stat.st_size,
                })
                entry = existing
            else:
                existing_ids = {e["id"] for e in self._state["modules"]}
                mod_id = self._make_unique_id(Path(safe_name).stem, existing_ids)
                next_order = max((int(e.get("order", 0)) for e in self._state["modules"]), default=-1) + 1
                entry = {
                    "id": mod_id,
                    "filename": safe_name,
                    "name": name,
                    "shortName": short_name,
                    "language": normalize_lang_code(language) or parsed["language"],
                    "description": "",
                    "format": "zefania-xml",
                    "booksCount": parsed["booksCount"],
                    "versesCount": parsed["versesCount"],
                    "versification": parsed["versification"],
                    "hidden": False,
                    "order": next_order,
                    "isStarter": False,
                    "stripMarkup": True,
                    "canonicalOnly": True,
                    "cleanVersion": CLEAN_VERSION,
                    "onlineSourceId": online_source_id,
                    "mtime": stat.st_mtime,
                    "size": stat.st_size,
                }
                self._state["modules"].append(entry)

            self._state["firstRunWelcome"] = False
            self._build_cache(mod_id, parsed)
            self._save_state()
            return self._public_entry(entry)


def _detect_bolls_lang_code(lang_label: str) -> str:
    low = str(lang_label or "").strip().lower()
    checks = [
        (("ukrainian", "українськ"), "uk"),
        (("russian", "русск"), "ru"),
        (("english",), "en"),
        (("polish", "polsk"), "pl"),
        (("german", "deutsch"), "de"),
        (("french", "français", "francais"), "fr"),
        (("spanish", "español", "espanol"), "es"),
        (("romanian", "română", "romana"), "ro"),
        (("czech", "češ", "cesk"), "cs"),
        (("hebrew",), "he"),
        (("greek",), "el"),
    ]
    for needles, code in checks:
        if any(n in low for n in needles):
            return code
    slug = re.sub(r"[^a-z]+", "", low.split()[0] if low.split() else "")
    return slug[:6] or "other"


def bolls_verses_to_zefania_xml(
    translation_meta: dict[str, Any],
    verses_list: list[dict[str, Any]],
    book_names_by_num: dict[int, str] | None = None,
) -> str:
    title = str(translation_meta.get("name") or translation_meta.get("id") or "Bible")
    lang = normalize_lang_code(str(translation_meta.get("language") or ""))
    tid = str(translation_meta.get("id") or "")
    names_map = book_names_by_num or {}

    grouped: dict[int, dict[int, dict[int, str]]] = {}
    for v in verses_list or []:
        if not isinstance(v, dict):
            continue
        bnum_raw = v.get("book")
        ch_raw = v.get("chapter")
        v_raw = v.get("verse")
        if bnum_raw is None or ch_raw is None or v_raw is None:
            continue
        bnum = int(bnum_raw)
        if not (1 <= bnum <= 66):
            continue
        txt = clean_verse_text(str(v.get("text") or ""), strip_markup=True)
        if not txt:
            continue
        grouped.setdefault(bnum, {}).setdefault(int(ch_raw), {})[int(v_raw)] = txt

    lines = [
        '<?xml version="1.0" encoding="utf-8"?>',
        f'<XMLBIBLE biblename="{xml_escape(title, {"\"": "&quot;"})}">',
        "<INFORMATION>",
        f"  <title>{xml_escape(title)}</title>",
        f"  <language>{xml_escape(lang)}</language>",
        f"  <identifier>{xml_escape(tid)}</identifier>",
        "</INFORMATION>",
    ]
    for bnum in sorted(grouped.keys()):
        bid = CANONICAL_BOOK_IDS[bnum - 1]
        bname = (names_map.get(bnum) or ENGLISH_BOOK_NAMES.get(bid, bid)).strip()
        lines.append(f'<BIBLEBOOK bnumber="{bnum}" bname="{xml_escape(bname, {"\"": "&quot;"})}">')
        chapters = grouped[bnum]
        for ch_num in sorted(chapters.keys()):
            v_map = chapters[ch_num]
            if not v_map:
                continue
            lines.append(f'<CHAPTER cnumber="{ch_num}">')
            for v_num in sorted(v_map.keys()):
                lines.append(f'<VERS vnumber="{v_num}">{xml_escape(v_map[v_num])}</VERS>')
            lines.append("</CHAPTER>")
        lines.append("</BIBLEBOOK>")
    lines.append("</XMLBIBLE>")
    return "\n".join(lines)


class OnlineCatalog:
    def __init__(self, library: BibleLibrary):
        self.library = library
        self.catalog_cache_path = library.cache_dir / "bolls_catalog.json"
        self._jobs: dict[str, dict[str, Any]] = {}
        self._lock = threading.Lock()

    def _http_get_json(self, url: str, timeout: float = 20.0) -> Any:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "BiblePlus/0.3 (https://bolls.life)"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def _http_get_bytes(self, url: str, timeout: float = 45.0, progress_cb=None) -> bytes:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "BiblePlus/0.3 (https://bolls.life)"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            total = int(resp.headers.get("Content-Length") or "0")
            chunks: list[bytes] = []
            read_so_far = 0
            while True:
                chunk = resp.read(65536)
                if not chunk:
                    break
                chunks.append(chunk)
                read_so_far += len(chunk)
                if progress_cb and total > 0:
                    progress_cb(min(1.0, read_so_far / total))
            return b"".join(chunks)

    def _load_raw_catalog(self, force_refresh: bool = False) -> list[dict[str, Any]]:
        raw_data: Any = None
        if not force_refresh and self.catalog_cache_path.exists():
            age = time.time() - self.catalog_cache_path.stat().st_mtime
            if age < 86400:
                with contextlib.suppress(Exception):
                    raw_data = json.loads(self.catalog_cache_path.read_text(encoding="utf-8"))

        if raw_data is None:
            raw_data = self._http_get_json(f"{BOLLS_BASE_URL}/static/bolls/app/views/languages.json", timeout=20.0)
            with contextlib.suppress(OSError):
                self.catalog_cache_path.write_text(json.dumps(raw_data, ensure_ascii=False), encoding="utf-8")

        return raw_data if isinstance(raw_data, list) else []

    def list_translations(self, force_refresh: bool = False) -> dict[str, Any]:
        lang_groups = self._load_raw_catalog(force_refresh=force_refresh)
        installed_map = {
            m.get("onlineSourceId"): m["id"]
            for m in self.library.list_modules()["modules"]
            if m.get("onlineSourceId")
        }

        items: list[dict[str, Any]] = []
        for grp in lang_groups:
            if not isinstance(grp, dict):
                continue
            lang_label = str(grp.get("language") or "").strip()
            norm_lang = _detect_bolls_lang_code(lang_label)
            for tr in grp.get("translations", []) or []:
                if not isinstance(tr, dict):
                    continue
                tid = str(tr.get("short_name") or "").strip()
                if not tid:
                    continue
                full_name = str(tr.get("full_name") or tid).strip()
                items.append({
                    "id": tid,
                    "name": full_name,
                    "englishName": full_name,
                    "shortName": tid[:14],
                    "language": lang_label,
                    "normLanguage": norm_lang,
                    "languageName": lang_label,
                    "numberOfBooks": 0,
                    "installed": tid in installed_map,
                    "installedModuleId": installed_map.get(tid, ""),
                })

        return {"translations": items}

    def start_install(self, translation_id: str) -> str:
        tid = str(translation_id or "").strip()
        if not tid:
            raise ValueError("Не вказано ID перекладу.")
        job_id = uuid.uuid4().hex[:12]
        now = time.time()
        with self._lock:
            stale = [
                jid for jid, j in self._jobs.items()
                if j.get("status") in ("done", "error") and (now - float(j.get("createdAt", now))) > 3600
            ]
            for jid in stale:
                self._jobs.pop(jid, None)
            self._jobs[job_id] = {
                "jobId": job_id,
                "translationId": tid,
                "status": "downloading",
                "progress": 5,
                "detail": "Підготовка завантаження…",
                "module": None,
                "error": "",
                "createdAt": now,
            }
        threading.Thread(target=self._run_install_job, args=(job_id, tid), daemon=True).start()
        return job_id

    def get_job_status(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            job = self._jobs.get(job_id)
            return dict(job) if job else None

    def _update_job(self, job_id: str, **kwargs: Any) -> None:
        with self._lock:
            if job_id in self._jobs:
                self._jobs[job_id].update(kwargs)

    def _lookup_catalog_meta(self, tid: str) -> tuple[str, str]:
        if self.catalog_cache_path.exists():
            with contextlib.suppress(Exception):
                groups = json.loads(self.catalog_cache_path.read_text(encoding="utf-8"))
                for grp in groups or []:
                    lang_label = str(grp.get("language") or "")
                    for tr in grp.get("translations", []) or []:
                        if str(tr.get("short_name") or "").strip() == tid:
                            return str(tr.get("full_name") or tid).strip(), _detect_bolls_lang_code(lang_label)
        return tid, ""

    def _run_install_job(self, job_id: str, tid: str) -> None:
        try:
            full_name, norm_lang = self._lookup_catalog_meta(tid)
            encoded_tid = urllib.parse.quote(tid, safe="")

            book_names: dict[int, str] = {}
            self._update_job(job_id, progress=10, detail="Отримання назв книг…")
            with contextlib.suppress(Exception):
                books_data = self._http_get_json(f"{BOLLS_BASE_URL}/get-books/{encoded_tid}/", timeout=15.0)
                if isinstance(books_data, list):
                    for b in books_data:
                        if isinstance(b, dict) and b.get("bookid") is not None and b.get("name"):
                            book_names[int(b["bookid"])] = str(b["name"]).strip()

            def _on_dl(frac: float) -> None:
                self._update_job(job_id, progress=15 + int(frac * 65), detail="Завантаження перекладу…")

            self._update_job(job_id, progress=15, detail="Завантаження перекладу…")
            verses_list: list[dict[str, Any]]
            try:
                zip_bytes = self._http_get_bytes(f"{BOLLS_BASE_URL}/static/translations/{encoded_tid}.zip", progress_cb=_on_dl)
                with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
                    json_members = [m for m in zf.namelist() if m.lower().endswith(".json")]
                    if not json_members:
                        raise ValueError("ZIP-архів перекладу не містить JSON.")
                    verses_list = json.loads(zf.read(json_members[0]).decode("utf-8"))
            except urllib.error.HTTPError as http_err:
                if http_err.code != 404:
                    raise
                json_bytes = self._http_get_bytes(f"{BOLLS_BASE_URL}/static/translations/{encoded_tid}.json", progress_cb=_on_dl)
                verses_list = json.loads(json_bytes.decode("utf-8"))

            if not isinstance(verses_list, list) or len(verses_list) == 0:
                raise ValueError("Отримано порожній переклад із Bolls.life.")

            self._update_job(job_id, status="converting", progress=88, detail="Збереження Zefania XML…")
            if not norm_lang:
                sample_texts = [str(v.get("text") or "") for v in verses_list[:30] if isinstance(v, dict)]
                norm_lang = detect_language(sample_texts, tid)

            xml_text = bolls_verses_to_zefania_xml(
                {"id": tid, "name": full_name, "language": norm_lang},
                verses_list,
                book_names,
            )
            short_name = suggest_short_name(full_name, tid) or tid[:14]

            mod = self.library.register_generated_xml(
                filename=f"{tid}.xml",
                xml_text=xml_text,
                name=full_name,
                short_name=short_name,
                language=norm_lang,
                online_source_id=tid,
            )
            self._update_job(job_id, status="done", progress=100, detail="Готово!", module=mod)
        except urllib.error.URLError as exc:
            self._update_job(job_id, status="error", error=f"Помилка мережі: {exc.reason}")
        except Exception as exc:
            self._update_job(job_id, status="error", error=str(exc))
