import json
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "desktop"))

from bible_library import (  # noqa: E402
    BibleLibrary,
    CLEAN_VERSION,
    OnlineCatalog,
    bolls_verses_to_zefania_xml,
    clean_verse_text,
    normalize_for_search,
    parse_bible_file,
)


class TestBibleLibrary(unittest.TestCase):
    def test_real_xml_corpus(self):
        corpus_dir = ROOT / "переклади сергій"
        xml_files = sorted(corpus_dir.glob("*.xml"))
        self.assertGreaterEqual(len(xml_files), 18, "Expected all 18 XML files in corpus")

        for xml_path in xml_files:
            with self.subTest(file=xml_path.name):
                parsed = parse_bible_file(xml_path, strip_markup=True, canonical_only=True)
                self.assertEqual(parsed["format"], "zefania-xml")
                self.assertGreater(parsed["versesCount"], 10000)
                if "Деркач" in xml_path.name:
                    self.assertEqual(parsed["booksCount"], 29)
                else:
                    self.assertEqual(parsed["booksCount"], 66)

                if any(k in xml_path.name for k in ("Турконяк", "Хоменко", "RU - Синодальный.xml")):
                    self.assertGreater(parsed["skippedBooks"], 0)

                if xml_path.name.startswith("UA "):
                    self.assertEqual(parsed["language"], "uk")
                elif xml_path.name.startswith("RU"):
                    self.assertEqual(parsed["language"], "ru")
                elif xml_path.name.startswith("EN "):
                    self.assertEqual(parsed["language"], "en")

                sample = parsed["sampleVerse"]
                self.assertTrue(sample["reference"])
                self.assertTrue(sample["text"])

    def test_mybible_sqlite3_and_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "test_mybible.SQLite3"
            con = sqlite3.connect(str(db_path))
            con.execute("CREATE TABLE info (name TEXT, value TEXT)")
            con.executemany(
                "INSERT INTO info VALUES (?, ?)",
                [
                    ("description", "Тестовий переклад MyBible"),
                    ("abbreviation", "ТМБ"),
                    ("language", "ukr"),
                ],
            )
            con.execute("CREATE TABLE books (book_number INTEGER, short_name TEXT, long_name TEXT)")
            con.executemany(
                "INSERT INTO books VALUES (?, ?, ?)",
                [(500, "Ів", "Івана"), (170, "Тов", "Товит")],
            )
            con.execute("CREATE TABLE verses (book_number INTEGER, chapter INTEGER, verse INTEGER, text TEXT)")
            con.executemany(
                "INSERT INTO verses VALUES (?, ?, ?, ?)",
                [
                    (500, 3, 16, "<J>Бо так <S>2316</S> полюбив Бог світ</J><f>[1] прим.</f><i>!</i>"),
                    (170, 1, 1, "Неканонічна книга"),
                ],
            )
            con.commit()
            con.close()

            parsed_raw = parse_bible_file(db_path, strip_markup=True, canonical_only=True)
            self.assertEqual(parsed_raw["format"], "mybible-sqlite3")
            self.assertEqual(parsed_raw["language"], "uk")
            self.assertEqual(parsed_raw["shortName"], "ТМБ")
            self.assertEqual(parsed_raw["booksCount"], 1)
            self.assertEqual(parsed_raw["skippedBooks"], 1)
            self.assertEqual(parsed_raw["books"][0]["chapters"]["3"]["16"], "Бо так полюбив Бог світ !")

            zip_path = Path(tmp) / "test_mybible.zip"
            with zipfile.ZipFile(zip_path, "w") as zf:
                zf.write(db_path, arcname="nested/test_mybible.SQLite3")

            parsed_zip = parse_bible_file(zip_path, strip_markup=True, canonical_only=True)
            self.assertEqual(parsed_zip["format"], "mybible-sqlite3")
            self.assertEqual(parsed_zip["extractedFilename"], "test_mybible.SQLite3")
            self.assertEqual(parsed_zip["booksCount"], 1)

    def test_osis_and_beblia_opensong_xml(self):
        with tempfile.TemporaryDirectory() as tmp:
            osis_path = Path(tmp) / "osis_test.xml"
            osis_path.write_text(
                """<?xml version="1.0" encoding="UTF-8"?>
<osis xmlns="http://www.bibletechnologies.net/2003/OSIS/namespace">
  <osisText osisIDWork="UKR">
    <header><work osisWork="UKR"><title>OSIS Test</title><language>uk</language></work></header>
    <div type="book" osisID="John">
      <title>Івана</title>
      <verse sID="John.3.16"/>Бо так полюбив<note>примітка</note> Бог світ<verse eID="John.3.16"/>
      <verse osisID="John.3.17">Бо не послав Бог Сина</verse>
    </div>
  </osisText>
</osis>""",
                encoding="utf-8",
            )
            p_osis = parse_bible_file(osis_path)
            self.assertEqual(p_osis["format"], "osis-xml")
            self.assertEqual(p_osis["books"][0]["chapters"]["3"]["16"], "Бо так полюбив Бог світ")
            self.assertEqual(p_osis["books"][0]["chapters"]["3"]["17"], "Бо не послав Бог Сина")

            beblia_path = Path(tmp) / "beblia.xml"
            beblia_path.write_text(
                """<bible translation="Beblia Test" language="en">
  <testament name="New">
    <book number="43" name="John">
      <chapter number="3">
        <verse number="16">For God so loved the world</verse>
      </chapter>
    </book>
  </testament>
</bible>""",
                encoding="utf-8",
            )
            p_beb = parse_bible_file(beblia_path)
            self.assertEqual(p_beb["format"], "beblia-xml")
            self.assertEqual(p_beb["books"][0]["id"], "JHN")

            opensong_path = Path(tmp) / "opensong.xmm"
            opensong_path.write_text(
                """<bible name="OpenSong Test">
  <b n="John"><c n="3"><v n="16">For God so loved</v></c></b>
</bible>""",
                encoding="utf-8",
            )
            p_os = parse_bible_file(opensong_path)
            self.assertEqual(p_os["format"], "opensong-xml")
            self.assertEqual(p_os["books"][0]["id"], "JHN")

    def test_library_lifecycle_starter_cache_and_import(self):
        with tempfile.TemporaryDirectory() as tmp:
            app_dir = Path(tmp) / "app"
            lib = BibleLibrary(app_dir, ROOT)
            listing = lib.list_modules()
            self.assertFalse(listing["firstRunWelcome"])
            ids = [m["id"] for m in listing["modules"]]
            self.assertIn("ua-cuv-2023", ids)
            self.assertIn("ru-synodal-1876", ids)
            self.assertIn("en-kjv-1769", ids)

            payload = lib.get_module_payload("ua-cuv-2023")
            self.assertIsNotNone(payload)
            self.assertEqual(len(payload["books"]), 66)

            # Preview + commit a real XML
            kulish_bytes = (ROOT / "переклади сергій" / "UA - Куліш і Пулюй 1871.xml").read_bytes()
            prev = lib.preview_upload("UA - Куліш і Пулюй 1871.xml", kulish_bytes)
            self.assertEqual(prev["booksCount"], 66)
            self.assertEqual(prev["shortName"], "Куліш")

            committed = lib.commit_staged(
                prev["stagingToken"],
                name="Біблія в пер. Куліша",
                short_name="Куліш",
                language="uk",
            )
            self.assertEqual(committed["shortName"], "Куліш")

            # Reorder modules and confirm order persists across reload
            reordered = lib.reorder_modules([committed["id"], "en-kjv-1769", "ua-cuv-2023"])
            self.assertEqual(reordered[0]["id"], committed["id"])
            self.assertEqual(reordered[1]["id"], "en-kjv-1769")

            # Delete starter and confirm it does not resurrect on reload
            self.assertTrue(lib.delete_module("ru-synodal-1876"))
            lib2 = BibleLibrary(app_dir, ROOT)
            ids2 = [m["id"] for m in lib2.list_modules()["modules"]]
            self.assertNotIn("ru-synodal-1876", ids2)
            self.assertEqual(ids2[0], committed["id"])
            self.assertEqual(ids2[1], "en-kjv-1769")

    def test_bolls_to_zefania_catalog_and_stress_marks(self):
        self.assertEqual(normalize_for_search("поча́тку її й"), "початку її й")
        xml_str = bolls_verses_to_zefania_xml(
            {"id": "UBIO", "name": "Українська Біблія (Огієнко)", "language": "uk"},
            [
                {"pk": 1, "book": 43, "chapter": 3, "verse": 16, "text": "Так бо <i>Бог</i> полюбив світ<S>2316</S><br/>"},
                {"pk": 2, "book": 70, "chapter": 1, "verse": 1, "text": "Неканонічна книга"},
            ],
            {43: "Івана"},
        )
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "bolls.xml"
            p.write_text(xml_str, encoding="utf-8")
            parsed = parse_bible_file(p)
            self.assertEqual(parsed["format"], "zefania-xml")
            self.assertEqual(parsed["booksCount"], 1)
            self.assertEqual(parsed["books"][0]["name"], "Івана")
            self.assertEqual(parsed["books"][0]["chapters"]["3"]["16"], "Так бо Бог полюбив світ")

            lib = BibleLibrary(Path(tmp) / "app", ROOT)
            cat = OnlineCatalog(lib)
            cat.catalog_cache_path.write_text(
                json.dumps([
                    {
                        "language": "Ukrainian Українська",
                        "translations": [
                            {"short_name": "UBIO", "full_name": "Огієнко 1962"},
                            {"short_name": "UTT", "full_name": "Турконяк"},
                        ],
                    }
                ]),
                encoding="utf-8",
            )
            res = cat.list_translations(force_refresh=False)
            self.assertEqual(len(res["translations"]), 2)
            self.assertEqual(res["translations"][0]["normLanguage"], "uk")
            self.assertEqual(res["translations"][0]["id"], "UBIO")

    def test_clean_footnote_artifacts_and_rescan_preserves_order(self):
        self.assertEqual(
            clean_verse_text("ⓑАдже не послав Бог [Свого] Сина <sup>a</sup>† і ї й є ґ &lt;sup&gt;b&lt;/sup&gt; &#9425;"),
            "Адже не послав Бог [Свого] Сина і ї й є ґ",
        )
        self.assertEqual(
            clean_verse_text("У\u20ddЯк Мойсей <sup>ⓨ</sup>підняв змія"),
            "Як Мойсей підняв змія",
        )
        xml_str = bolls_verses_to_zefania_xml(
            {"id": "CUV23", "name": "Сучасний переклад", "language": "uk"},
            [
                {"pk": 1, "book": 43, "chapter": 3, "verse": 17, "text": "ⓑАдже не послав Бог [Свого] Сина<sup>b</sup>"},
            ],
            {43: "Івана"},
        )
        self.assertNotIn("ⓑ", xml_str)
        self.assertIn("Адже не послав Бог [Свого] Сина", xml_str)

        with tempfile.TemporaryDirectory() as tmp:
            app_dir = Path(tmp) / "app"
            lib = BibleLibrary(app_dir, ROOT)
            # Simulate an already-downloaded CUV23.xml with baked-in ⓑ and stale cleanVersion=1
            cuv_path = lib.bibles_dir / "CUV23.xml"
            cuv_path.write_text(
                '<?xml version="1.0" encoding="utf-8"?>'
                '<XMLBIBLE biblename="CUV23"><BIBLEBOOK bnumber="43" bname="Івана">'
                '<CHAPTER cnumber="3"><VERS vnumber="17">ⓑАдже не послав Бог</VERS></CHAPTER>'
                "</BIBLEBOOK></XMLBIBLE>",
                encoding="utf-8",
            )
            lib.rescan()
            reordered = lib.reorder_modules(["cuv23", "en-kjv-1769", "ru-synodal-1876", "ua-cuv-2023"])
            self.assertEqual([m["id"] for m in reordered], ["cuv23", "en-kjv-1769", "ru-synodal-1876", "ua-cuv-2023"])

            # Force stale cleanVersion on disk and update metadata to verify rescan cleans cache without losing order/name
            state = json.loads(lib.library_path.read_text(encoding="utf-8"))
            for entry in state["modules"]:
                if entry["id"] == "cuv23":
                    entry["cleanVersion"] = 1
                    entry["name"] = "Мій УБТ"
                    entry["shortName"] = "МійУБТ"
            lib.library_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")

            lib2 = BibleLibrary(app_dir, ROOT)
            ids_after = [m["id"] for m in lib2.list_modules()["modules"]]
            self.assertEqual(ids_after, ["cuv23", "en-kjv-1769", "ru-synodal-1876", "ua-cuv-2023"])

            # Rescan with and without preferred_order also preserves custom order
            rescanned = lib2.rescan()
            self.assertEqual([m["id"] for m in rescanned], ["cuv23", "en-kjv-1769", "ru-synodal-1876", "ua-cuv-2023"])
            rescanned_pref = lib2.rescan(preferred_order=["en-kjv-1769", "cuv23", "ru-synodal-1876", "ua-cuv-2023"])
            self.assertEqual([m["id"] for m in rescanned_pref], ["en-kjv-1769", "cuv23", "ru-synodal-1876", "ua-cuv-2023"])

            payload = lib2.get_module_payload("cuv23")
            self.assertEqual(payload["name"], "Мій УБТ")
            self.assertEqual(payload["shortName"], "МійУБТ")
            self.assertEqual(payload["books"][0]["chapters"]["3"]["17"], "Адже не послав Бог")
            state_after = json.loads(lib2.library_path.read_text(encoding="utf-8"))
            cuv_entry = next(e for e in state_after["modules"] if e["id"] == "cuv23")
            self.assertEqual(cuv_entry["cleanVersion"], CLEAN_VERSION)

    def test_deuterocanonical_books_when_canonical_only_false(self):
        corpus_dir = ROOT / "переклади сергій"
        for fname in ("UA - Хоменко.xml", "UA - Турконяк 2011 (BibleShow).xml", "RU - Синодальный.xml"):
            xml_path = corpus_dir / fname
            with self.subTest(file=fname):
                parsed = parse_bible_file(xml_path, strip_markup=True, canonical_only=False)
                self.assertGreater(parsed["booksCount"], 66)
                self.assertEqual(parsed["skippedBooks"], 0)
                book_ids = {b["id"] for b in parsed["books"]}
                self.assertTrue({"TOB", "JDT", "WIS", "SIR", "BAR", "1MA"}.issubset(book_ids))

        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "dc_mybible.SQLite3"
            con = sqlite3.connect(str(db_path))
            con.execute("CREATE TABLE info (name TEXT, value TEXT)")
            con.execute("INSERT INTO info VALUES ('description', 'DC MyBible')")
            con.execute("CREATE TABLE books (book_number INTEGER, short_name TEXT, long_name TEXT)")
            con.executemany("INSERT INTO books VALUES (?, ?, ?)", [(500, "Ів", "Івана"), (170, "Тов", "Товит")])
            con.execute("CREATE TABLE verses (book_number INTEGER, chapter INTEGER, verse INTEGER, text TEXT)")
            con.executemany("INSERT INTO verses VALUES (?, ?, ?, ?)", [(500, 3, 16, "Бо так полюбив Бог світ"), (170, 1, 1, "Книга Товита")])
            con.commit()
            con.close()

            parsed_mb = parse_bible_file(db_path, canonical_only=False)
            self.assertEqual(parsed_mb["booksCount"], 2)
            self.assertEqual(parsed_mb["skippedBooks"], 0)
            self.assertEqual([b["id"] for b in parsed_mb["books"]], ["JHN", "TOB"])

            osis_path = Path(tmp) / "dc_osis.xml"
            osis_path.write_text(
                """<?xml version="1.0" encoding="UTF-8"?>
<osis xmlns="http://www.bibletechnologies.net/2003/OSIS/namespace">
  <osisText osisIDWork="DC">
    <header><work osisWork="DC"><title>OSIS DC</title><language>uk</language></work></header>
    <div type="book" osisID="John"><title>Івана</title><verse osisID="John.3.16">Бо так полюбив</verse></div>
    <div type="book" osisID="Tob"><title>Товита</title><verse osisID="Tob.1.1">Слово Товита</verse></div>
  </osisText>
</osis>""",
                encoding="utf-8",
            )
            parsed_osis = parse_bible_file(osis_path, canonical_only=False)
            self.assertEqual(parsed_osis["booksCount"], 2)
            self.assertEqual(parsed_osis["skippedBooks"], 0)
            self.assertEqual([b["id"] for b in parsed_osis["books"]], ["JHN", "TOB"])


if __name__ == "__main__":
    unittest.main()
