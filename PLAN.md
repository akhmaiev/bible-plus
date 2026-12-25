# Bible Plus — План розробки

## Мета проєкту
Створити надійну **офлайн-програму для Windows**, яка дозволяє оператору за 2–3 секунди знайти потрібний вірш (за посиланням або словами з тексту) та акуратно вивести його на проєктор у залі, трансляцію OBS та суфлер для проповідника — без рамок, затримок і залежності від інтернету.

---

## Статус етапів

* **Етап 1 — Офлайн HTML-версія (`✅ Виконано`):**
  * Працює напряму у Chrome/Edge без вебсервера (`BroadcastChannel` + `localStorage` fallback).
  * Розумний парсер посилань із виправленням розкладки та повнотекстовим пошуком.
* **Етап 2 — Desktop `.exe` + Паралельний переклад (`✅ Виконано`):**
  * Зв’язка **Python 3.13 + `pywebview` (EdgeChromium) + PyInstaller** → [`dist\Bible Plus.exe`](dist/Bible%20Plus.exe).
  * Автовизначення 2-го монітора, безрамковий titlebar під тему, двомовність (`UA / ENG`), 4 теми UI (**Графіт** за замовчуванням), 12-кроковий тур.
* **Етап 3 — Бібліотека перекладів (`✅ Виконано`):**
  * Стандартне зберігання `.xml` / `.SQLite3` у `%APPDATA%\Bible Plus\bibles\` із SQLite-кешем і лінивим завантаженням.
  * Стартовий пакет (`starter/`: CUV 2023, Synodal 1876, KJV 1769), режим розробки `--web` (`dev_web.bat`), універсальний імпорт із попереднім переглядом та онлайн-каталог **`bolls.life`**.
* **Етап 4 — Екрани (OBS / Суфлер / LAN) та стабілізація `v0.3.0` (`✅ Виконано`):**
  * Вкладка **«Екрани»**: проєктор залу з автозапуском, прозорий OBS Overlay ([`overlay.html`](overlay.html)), суфлер ([`stage.html`](stage.html) зі статусом залу під час `B`/`C`), read-only LAN-сервер (`17821`) із вибором IPv4-інтерфейсу.
  * Винесено спільний рендерер слайдів ([`js/slideRenderer.js`](js/slideRenderer.js)); усунуто баги імпорту (`formatModBadgeLabel`), збереження налаштувань екранів, `/js/syncChannel.js` у LAN allowlist та `canonicalOnly=false` для неканонічних книг.
  * Додано мультивірші у паралельному режимі (до 5 віршів), оновлення історії/закріплених під активний переклад, збереження фону на диску (`/api/background`), вирівняно `i18n` і виправлено дрібні дефекти UI.
  * Офлайн-демо збірник [`desktop/build_demo.py`](desktop/build_demo.py) → `dist\Bible Plus Demo.zip`.

---

## Архітектура

```mermaid
flowchart LR
    OP["index.html — Пульт оператора"] -->|"BroadcastChannel / postMessage"| PROJ["projector.html — Проєктор залу"]
    OP -->|"POST /api/live"| HUB["LiveBroadcastHub (Python SSE)"]
    HUB -->|"SSE /api/live-stream (read-only LAN 17821)"| OBS["overlay.html — OBS Overlay"]
    HUB -->|"SSE /api/live-stream (read-only LAN 17821)"| STG["stage.html — Суфлер"]
    LIB[("bibles/*.xml, .SQLite3 + cache")] --> OP
    BG[("backgrounds/current.json + state.json")] --> OP
    SR["js/slideRenderer.js"] --- OP
    SR --- PROJ
    SR --- OBS
    SR --- STG
```

---

## Перевірка та збірка
* **Python-тести (безпека, LAN, фон, імпорт, неканонічні книги):** `python -m unittest discover -s tests -p "test_*.py" -v`
* **Браузерні тести парсера, версифікації, `SlideRenderer` і `BibleStore`:** [`tests/test-runner.html`](tests/test-runner.html)
* **Збірка Windows `.exe`:** `powershell -ExecutionPolicy Bypass -File desktop\build_exe.ps1`
* **Збірка офлайн-демо:** `python desktop\build_demo.py`
