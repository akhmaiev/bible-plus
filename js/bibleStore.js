(function (global) {
  'use strict';

  var DB_NAME = 'church-bible-db';
  var DB_VERSION = 1;
  var STORE_MODULES = 'modules';
  var STORE_BACKGROUNDS = 'backgrounds';
  var LS_STATE_KEY = 'church-bible-operator-state';
  var MAX_CACHED_MODULES = 4;

  var DEFAULT_HOTKEYS = {
    searchRef: 'KeyF',
    searchText: 'KeyS',
    openBooks: 'KeyG',
    sendLive: 'Enter',
    prevVerse: 'ArrowUp',
    nextVerse: 'ArrowDown',
    toggleBlack: 'KeyB',
    toggleClear: 'KeyC'
  };

  var DEFAULT_THEME = {
    presetId: 'midnight',
    bgColor: '#070b14',
    bgGradient: 'radial-gradient(ellipse at 50% 35%, #162238 0%, #070b14 75%)',
    textColor: '#f8fafc',
    refColor: '#93c5fd',
    accentColor: '#3b82f6',
    bgImageId: null,
    bgImageDataUrl: null,
    bgVideoId: null,
    bgVideoUrl: null,
    bgVideoName: '',
    clearToBlack: false,
    dimOpacity: 0.55,
    fontFamily: 'sans',
    maxFontSize: 84,
    refSize: 50,
    fontWeight: '600',
    lineHeight: 1.32,
    paddingPct: 7,
    transitionMs: 420,
    textAlign: 'center',
    refAlign: 'right',
    refVPos: 'bottom',
    showTranslation: false,
    showDualTranslation: true,
    dualTrScale: 0.7,
    showDualDivider: true,
    secondaryScale: 1,
    secondaryStyle: 'warm',
    dualRefMode: 'bottom-combined',
    dualLayout: 'stack'
  };

  function clampNum(val, min, max, fallback) {
    var n = Number(val);
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeTheme(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var out = Object.assign({}, DEFAULT_THEME, src);

    if (src.maxFontSize != null) {
      out.maxFontSize = Math.round(clampNum(src.maxFontSize, 44, 120, 84));
    } else if (src.fontScale != null) {
      out.maxFontSize = Math.round(clampNum(84 * Number(src.fontScale), 44, 120, 84));
    } else {
      out.maxFontSize = 84;
    }

    if (src.refSize != null) {
      out.refSize = Math.round(clampNum(src.refSize, 30, 72, 50));
    } else if (src.refScale != null) {
      out.refSize = Math.round(clampNum(50 * Number(src.refScale), 30, 72, 50));
    } else {
      out.refSize = 50;
    }

    if (src.refAlign === 'left' || src.refAlign === 'center' || src.refAlign === 'right') {
      out.refAlign = src.refAlign;
    } else if (src.refPosition === 'top' || src.refPosition === 'bottom-center') {
      out.refAlign = 'center';
    } else {
      out.refAlign = 'right';
    }

    if (src.refVPos === 'top' || src.refVPos === 'bottom') {
      out.refVPos = src.refVPos;
    } else if (src.refPosition === 'top') {
      out.refVPos = 'top';
    } else {
      out.refVPos = 'bottom';
    }

    out.fontWeight = (String(src.fontWeight || '600') === '400') ? '400' : '600';
    out.textAlign = (src.textAlign === 'left' || src.textAlign === 'right') ? src.textAlign : 'center';
    out.paddingPct = (Number(src.paddingPct) === 4) ? 4 : 7;
    var tMs = Number(src.transitionMs);
    if (!isFinite(tMs) || src.transitionMs == null || tMs === 240) out.transitionMs = 420;
    else if (tMs <= 0) out.transitionMs = 0;
    else if (tMs <= 200) out.transitionMs = 150;
    else out.transitionMs = 420;

    if (src.dualRefMode === 'inline-end' || src.dualRefMode === 'smart') {
      out.dualRefMode = 'inline-end';
    } else {
      out.dualRefMode = 'bottom-combined';
    }
    out.dualLayout = (src.dualLayout === 'columns') ? 'columns' : 'stack';
    out.showDualTranslation = src.showDualTranslation !== false;
    out.dualTrScale = Math.round(clampNum(src.dualTrScale, 0.5, 1.0, 0.7) * 100) / 100;
    out.showDualDivider = src.showDualDivider !== false;
    out.secondaryScale = 1;
    return out;
  }

  var THEME_PRESETS = [
    {
      id: 'midnight',
      label: 'Нічне небо',
      bgColor: '#070b14',
      bgGradient: 'radial-gradient(ellipse at 50% 35%, #162238 0%, #070b14 75%)',
      textColor: '#f8fafc',
      refColor: '#93c5fd',
      accentColor: '#3b82f6'
    },
    {
      id: 'warm-dark',
      label: 'Теплий вечір',
      bgColor: '#120c08',
      bgGradient: 'radial-gradient(ellipse at 50% 35%, #2b1d12 0%, #0f0a06 75%)',
      textColor: '#fef9ef',
      refColor: '#f6ad55',
      accentColor: '#d97706'
    },
    {
      id: 'emerald-night',
      label: 'Тихий ліс',
      bgColor: '#07110e',
      bgGradient: 'radial-gradient(ellipse at 50% 35%, #123026 0%, #060f0c 75%)',
      textColor: '#f0fdf4',
      refColor: '#6ee7b7',
      accentColor: '#10b981'
    },
    {
      id: 'pure-black',
      label: 'Чистий чорний',
      bgColor: '#000000',
      bgGradient: 'none',
      textColor: '#ffffff',
      refColor: '#cbd5e1',
      accentColor: '#64748b'
    },
    {
      id: 'pure-white',
      label: 'Чистий білий',
      bgColor: '#ffffff',
      bgGradient: 'none',
      textColor: '#0f172a',
      refColor: '#0f172a',
      accentColor: '#cbd5e1'
    }
  ];

  var dbInstance = null;
  var dbUnavailable = false;
  var moduleBooksCache = Object.create(null);
  var moduleCacheOrder = [];
  var inflightLoads = Object.create(null);
  var demoModuleResolvers = Object.create(null);

  function isDemoMode() {
    return !!(global && global.__BIBLE_DEMO__);
  }

  if (global) {
    global.__BIBLE_DEMO_MODULES__ = global.__BIBLE_DEMO_MODULES__ || Object.create(null);
    global.__BIBLE_DEMO_REGISTER__ = function (modId, books) {
      if (!modId) return;
      global.__BIBLE_DEMO_MODULES__[modId] = Array.isArray(books) ? books : [];
      var resolvers = demoModuleResolvers[modId];
      if (resolvers) {
        delete demoModuleResolvers[modId];
        for (var i = 0; i < resolvers.length; i++) {
          resolvers[i].resolve(global.__BIBLE_DEMO_MODULES__[modId]);
        }
      }
    };
  }

  function loadDemoModuleScript(modId) {
    if (global && global.__BIBLE_DEMO_MODULES__ && global.__BIBLE_DEMO_MODULES__[modId]) {
      return Promise.resolve(global.__BIBLE_DEMO_MODULES__[modId]);
    }
    return new Promise(function (resolve, reject) {
      demoModuleResolvers[modId] = demoModuleResolvers[modId] || [];
      demoModuleResolvers[modId].push({ resolve: resolve, reject: reject });
      if (demoModuleResolvers[modId].length > 1) return;

      var basePath = (global && global.__BIBLE_DEMO__ && global.__BIBLE_DEMO__.basePath)
        ? String(global.__BIBLE_DEMO__.basePath)
        : '';
      var script = document.createElement('script');
      script.charset = 'utf-8';
      script.src = basePath + 'demo-data/' + encodeURIComponent(modId) + '.js';
      script.onload = function () {
        if (global && global.__BIBLE_DEMO_MODULES__ && global.__BIBLE_DEMO_MODULES__[modId]) {
          var pending = demoModuleResolvers[modId];
          if (pending) {
            delete demoModuleResolvers[modId];
            for (var i = 0; i < pending.length; i++) {
              pending[i].resolve(global.__BIBLE_DEMO_MODULES__[modId]);
            }
          }
        }
      };
      script.onerror = function () {
        script.remove();
        var pending = demoModuleResolvers[modId];
        if (pending) {
          delete demoModuleResolvers[modId];
          var err = new Error('Failed to load demo module: ' + modId);
          for (var i = 0; i < pending.length; i++) {
            pending[i].reject(err);
          }
        }
      };
      document.head.appendChild(script);
    });
  }

  function openDatabase() {
    return new Promise(function (resolve) {
      if (dbUnavailable || typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      if (dbInstance) {
        resolve(dbInstance);
        return;
      }
      try {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (evt) {
          var db = evt.target.result;
          if (!db.objectStoreNames.contains(STORE_MODULES)) {
            db.createObjectStore(STORE_MODULES, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_BACKGROUNDS)) {
            db.createObjectStore(STORE_BACKGROUNDS, { keyPath: 'id' });
          }
        };
        req.onsuccess = function (evt) {
          dbInstance = evt.target.result;
          resolve(dbInstance);
        };
        req.onerror = function () {
          dbUnavailable = true;
          resolve(null);
        };
      } catch (e) {
        dbUnavailable = true;
        resolve(null);
      }
    });
  }

  function idbPut(storeName, item) {
    return openDatabase().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(storeName, 'readwrite');
          var store = tx.objectStore(storeName);
          var req = store.put(item);
          req.onsuccess = function () { resolve(true); };
          req.onerror = function () { resolve(false); };
        } catch (e) {
          resolve(false);
        }
      });
    });
  }

  function idbDelete(storeName, id) {
    return openDatabase().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(storeName, 'readwrite');
          var store = tx.objectStore(storeName);
          var req = store.delete(id);
          req.onsuccess = function () { resolve(true); };
          req.onerror = function () { resolve(false); };
        } catch (e) {
          resolve(false);
        }
      });
    });
  }

  function idbGet(storeName, id) {
    return openDatabase().then(function (db) {
      if (!db || !id) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(storeName, 'readonly');
          var store = tx.objectStore(storeName);
          var req = store.get(id);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        } catch (e) {
          resolve(null);
        }
      });
    });
  }

  function apiFetchJson(url, options) {
    return fetch(url, options).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          throw new Error((data && data.error) ? data.error : ('HTTP ' + res.status));
        }
        return data;
      });
    });
  }

  function touchCache(modId, books, protectIds) {
    moduleBooksCache[modId] = books;
    var idx = moduleCacheOrder.indexOf(modId);
    if (idx !== -1) moduleCacheOrder.splice(idx, 1);
    moduleCacheOrder.push(modId);

    var protectedMap = Object.create(null);
    if (Array.isArray(protectIds)) {
      protectIds.forEach(function (id) { if (id) protectedMap[id] = true; });
    }
    protectedMap[modId] = true;

    while (moduleCacheOrder.length > MAX_CACHED_MODULES) {
      var candidateIdx = -1;
      for (var i = 0; i < moduleCacheOrder.length; i++) {
        if (!protectedMap[moduleCacheOrder[i]]) {
          candidateIdx = i;
          break;
        }
      }
      if (candidateIdx === -1) break;
      var evictId = moduleCacheOrder.splice(candidateIdx, 1)[0];
      delete moduleBooksCache[evictId];
    }
  }

  function invalidateModuleCache(modId) {
    if (!modId) return;
    delete moduleBooksCache[modId];
    var idx = moduleCacheOrder.indexOf(modId);
    if (idx !== -1) moduleCacheOrder.splice(idx, 1);
  }

  var RE_VERSE_ARTIFACTS_TEST = /<sup\b|[\u2460-\u24ff\u2776-\u2793\u2020\u2021\u20dd-\u20e4]/i;
  var RE_VERSE_ARTIFACTS_STRIP = /<sup\b[^>]*>[\s\S]*?<\/sup>|[\u2460-\u24ff\u2776-\u2793\u2020\u2021]+|.[\u20dd-\u20e4]+/gi;

  function sanitizeLoadedBooks(books) {
    if (!Array.isArray(books)) return books;
    for (var i = 0; i < books.length; i++) {
      var chs = books[i] && books[i].chapters;
      if (!chs) continue;
      var chKeys = Object.keys(chs);
      for (var j = 0; j < chKeys.length; j++) {
        var verses = chs[chKeys[j]];
        if (!verses) continue;
        var vKeys = Object.keys(verses);
        for (var k = 0; k < vKeys.length; k++) {
          var txt = verses[vKeys[k]];
          if (typeof txt === 'string' && RE_VERSE_ARTIFACTS_TEST.test(txt)) {
            verses[vKeys[k]] = txt.replace(RE_VERSE_ARTIFACTS_STRIP, '').replace(/\s+/g, ' ').trim();
          }
        }
      }
    }
    return books;
  }

  function fetchCatalogMeta() {
    if (isDemoMode()) {
      var list = (global && Array.isArray(global.__BIBLE_DEMO_CATALOG__))
        ? global.__BIBLE_DEMO_CATALOG__.map(function (m) { return Object.assign({}, m); })
        : [];
      return Promise.resolve({ modules: list, firstRunWelcome: false, biblesDir: '' });
    }
    return apiFetchJson('/api/modules');
  }

  function ensureModuleLoaded(modObjOrId, protectIds) {
    var modObj = (modObjOrId && typeof modObjOrId === 'object') ? modObjOrId : null;
    var modId = modObj ? modObj.id : String(modObjOrId || '');
    if (!modId) return Promise.resolve(null);

    if (modObj && Array.isArray(modObj.books) && modObj.books.length > 0) {
      touchCache(modId, modObj.books, protectIds);
      return Promise.resolve(modObj);
    }
    if (moduleBooksCache[modId]) {
      if (modObj) modObj.books = moduleBooksCache[modId];
      touchCache(modId, moduleBooksCache[modId], protectIds);
      return Promise.resolve(modObj || { id: modId, books: moduleBooksCache[modId] });
    }
    if (inflightLoads[modId]) {
      return inflightLoads[modId].then(function (loaded) {
        if (modObj && loaded && loaded.books) modObj.books = loaded.books;
        return modObj || loaded;
      });
    }

    if (isDemoMode()) {
      inflightLoads[modId] = loadDemoModuleScript(modId)
        .then(function (books) {
          sanitizeLoadedBooks(books);
          touchCache(modId, books, protectIds);
          if (modObj) {
            modObj.books = books;
            return modObj;
          }
          return { id: modId, books: books };
        })
        .finally(function () {
          delete inflightLoads[modId];
        });
      return inflightLoads[modId];
    }

    inflightLoads[modId] = apiFetchJson('/api/modules/' + encodeURIComponent(modId))
      .then(function (payload) {
        if (payload && Array.isArray(payload.books)) {
          sanitizeLoadedBooks(payload.books);
          touchCache(modId, payload.books, protectIds);
          if (modObj) {
            modObj.books = payload.books;
            return modObj;
          }
        }
        return payload;
      })
      .finally(function () {
        delete inflightLoads[modId];
      });

    return inflightLoads[modId];
  }

  function previewLocalFile(file, opts) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    var stripMarkup = !opts || opts.stripMarkup !== false;
    var canonicalOnly = !opts || opts.canonicalOnly !== false;
    return file.arrayBuffer().then(function (buf) {
      return apiFetchJson('/api/modules/preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Filename': encodeURIComponent(file.name || 'bible.xml'),
          'X-Strip-Markup': stripMarkup ? 'true' : 'false',
          'X-Canonical-Only': canonicalOnly ? 'true' : 'false'
        },
        body: buf
      });
    });
  }

  function commitLocalFile(payload) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    return apiFetchJson('/api/modules/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      if (res && res.module && res.module.id) {
        invalidateModuleCache(res.module.id);
      }
      return res.module;
    });
  }

  function updateModuleMeta(modId, patch) {
    if (isDemoMode()) {
      var list = (global && Array.isArray(global.__BIBLE_DEMO_CATALOG__)) ? global.__BIBLE_DEMO_CATALOG__ : [];
      var target = list.find(function (m) { return m.id === modId; });
      if (!target) return Promise.resolve(null);
      if (patch && typeof patch === 'object') {
        if (patch.name != null && String(patch.name).trim()) target.name = String(patch.name).trim().slice(0, 120);
        if (patch.shortName != null && String(patch.shortName).trim()) target.shortName = String(patch.shortName).trim().slice(0, 24);
        if (patch.language != null && String(patch.language).trim()) target.language = String(patch.language).trim();
        if ('hidden' in patch) target.hidden = !!patch.hidden;
        if ('order' in patch) target.order = Number(patch.order) || 0;
      }
      return Promise.resolve(Object.assign({}, target));
    }
    return apiFetchJson('/api/modules/' + encodeURIComponent(modId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch || {})
    }).then(function (res) {
      return res.module;
    });
  }

  function deleteModule(modId) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    return apiFetchJson('/api/modules/' + encodeURIComponent(modId), {
      method: 'DELETE'
    }).then(function (res) {
      invalidateModuleCache(modId);
      return res;
    });
  }

  function rescanModules(orderedIds) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    moduleBooksCache = Object.create(null);
    moduleCacheOrder = [];
    var opts = { method: 'POST' };
    if (Array.isArray(orderedIds) && orderedIds.length > 0) {
      opts.headers = { 'Content-Type': 'application/json' };
      opts.body = JSON.stringify({ orderedIds: orderedIds });
    }
    return apiFetchJson('/api/modules/rescan', opts);
  }

  function reorderModules(orderedIds) {
    var ids = Array.isArray(orderedIds) ? orderedIds : [];
    if (isDemoMode()) {
      var list = (global && Array.isArray(global.__BIBLE_DEMO_CATALOG__)) ? global.__BIBLE_DEMO_CATALOG__ : [];
      var orderMap = Object.create(null);
      ids.forEach(function (id, idx) { orderMap[id] = idx; });
      list.sort(function (a, b) {
        var oa = (a.id in orderMap) ? orderMap[a.id] : (ids.length + (a.order || 0));
        var ob = (b.id in orderMap) ? orderMap[b.id] : (ids.length + (b.order || 0));
        return oa - ob;
      });
      list.forEach(function (m, idx) { m.order = idx; });
      return Promise.resolve({ modules: list.map(function (m) { return Object.assign({}, m); }) });
    }
    return apiFetchJson('/api/modules/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds: ids })
    }).catch(function () {
      var chain = Promise.resolve();
      ids.forEach(function (id, idx) {
        chain = chain.then(function () {
          return updateModuleMeta(id, { order: idx }).catch(function () {});
        });
      });
      return chain;
    });
  }

  function openBiblesFolder() {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    return apiFetchJson('/api/open-bibles-folder', { method: 'POST' });
  }

  function dismissFirstRunWelcome() {
    if (isDemoMode()) return Promise.resolve({ ok: true });
    return apiFetchJson('/api/welcome-dismiss', { method: 'POST' });
  }

  function fetchOnlineCatalog(forceRefresh) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    var qs = forceRefresh ? '?refresh=1' : '';
    return apiFetchJson('/api/catalog' + qs);
  }

  function startOnlineInstall(translationId) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    return apiFetchJson('/api/catalog/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ translationId: translationId })
    });
  }

  function getOnlineInstallStatus(jobId) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    return apiFetchJson('/api/catalog/status/' + encodeURIComponent(jobId));
  }

  function saveBackgroundImage(dataUrl, fileName) {
    var id = 'bg-' + Date.now();
    var name = fileName || 'image';
    if (!isDemoMode()) {
      return apiFetchJson('/api/background', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id, name: name, dataUrl: dataUrl })
      }).then(function () {
        return { id: id, dataUrl: dataUrl, name: name };
      }).catch(function () {
        return idbPut(STORE_BACKGROUNDS, { id: id, name: name, dataUrl: dataUrl }).then(function () {
          return { id: id, dataUrl: dataUrl, name: name };
        });
      });
    }
    return idbPut(STORE_BACKGROUNDS, { id: id, name: name, dataUrl: dataUrl }).then(function () {
      return { id: id, dataUrl: dataUrl, name: name };
    });
  }

  function fetchSystemFonts() {
    if (isDemoMode()) return Promise.resolve([]);
    return apiFetchJson('/api/system-fonts')
      .then(function (res) { return (res && Array.isArray(res.fonts)) ? res.fonts : []; })
      .catch(function () { return []; });
  }

  function saveBackgroundVideo(file) {
    if (isDemoMode()) return Promise.reject(new Error('demo-desktop-only'));
    return file.arrayBuffer().then(function (buf) {
      return apiFetchJson('/api/background/video', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-Filename': encodeURIComponent(file.name || 'background.mp4')
        },
        body: buf
      });
    });
  }

  function removeBackgroundVideo() {
    if (isDemoMode()) return Promise.resolve({ ok: true });
    return apiFetchJson('/api/background/video', { method: 'DELETE' }).catch(function () { return { ok: false }; });
  }

  function loadBackgroundImage(id) {
    if (!isDemoMode()) {
      return apiFetchJson('/api/background').then(function (res) {
        if (res && res.exists && res.dataUrl) {
          return { id: res.id || id || 'current', name: res.name || 'image', dataUrl: res.dataUrl, video: res.video || null };
        }
        if (res && res.video && res.video.url) {
          return { id: null, name: '', dataUrl: null, video: res.video };
        }
        if (!id) return null;
        return idbGet(STORE_BACKGROUNDS, id).then(function (legacy) {
          if (legacy && legacy.dataUrl) {
            apiFetchJson('/api/background', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: legacy.id || id, name: legacy.name || 'image', dataUrl: legacy.dataUrl })
            }).catch(function () {});
          }
          return legacy;
        });
      }).catch(function () {
        return id ? idbGet(STORE_BACKGROUNDS, id) : null;
      });
    }
    return idbGet(STORE_BACKGROUNDS, id);
  }

  function removeBackgroundImage(id) {
    var idbPromise = id ? idbDelete(STORE_BACKGROUNDS, id) : Promise.resolve(true);
    if (!isDemoMode()) {
      return apiFetchJson('/api/background', { method: 'DELETE' })
        .catch(function () {})
        .then(function () { return idbPromise; });
    }
    return idbPromise;
  }

  function loadOperatorState() {
    try {
      var raw = localStorage.getItem(LS_STATE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  var remoteStateSaveTimer = null;
  var lastRemotePayloadStr = '';

  function fetchRemoteOperatorState() {
    if (isDemoMode()) return Promise.resolve(null);
    return apiFetchJson('/api/state').then(function (res) {
      return (res && res.state && typeof res.state === 'object') ? res.state : null;
    }).catch(function () {
      return null;
    });
  }

  function pushRemoteOperatorState(toSave) {
    if (isDemoMode()) return;
    var payloadStr = '';
    try {
      payloadStr = JSON.stringify(toSave);
    } catch (e) {
      return;
    }
    if (!payloadStr || payloadStr === lastRemotePayloadStr) return;
    if (remoteStateSaveTimer) window.clearTimeout(remoteStateSaveTimer);
    remoteStateSaveTimer = window.setTimeout(function () {
      remoteStateSaveTimer = null;
      lastRemotePayloadStr = payloadStr;
      apiFetchJson('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadStr
      }).catch(function () {});
    }, 250);
  }

  function saveOperatorState(state) {
    try {
      var toSave = {
        activeModuleId: state.activeModuleId,
        secondaryModuleId: state.secondaryModuleId || null,
        lastSecondaryModuleId: state.lastSecondaryModuleId || null,
        layout: state.layout || 'standard',
        splitPct: state.splitPct != null ? Number(state.splitPct) : null,
        bookPickerView: state.bookPickerView === 'list' ? 'list' : 'tiles',
        uiTheme: state.uiTheme || 'dark-graphite',
        uiLang: state.uiLang === 'en' ? 'en' : 'uk',
        verseFontSize: Number(state.verseFontSize) || 14,
        showVerseFontButtons: state.showVerseFontButtons !== false,
        uiZoom: Number(state.uiZoom) || 1.1,
        arrowMode: state.arrowMode || 'both',
        hotkeys: Object.assign({}, DEFAULT_HOTKEYS, state.hotkeys || {}),
        projectorScreenMode: state.projectorScreenMode || 'auto',
        projectorAutoOpen: !!state.projectorAutoOpen,
        overlayLayout: state.overlayLayout === 'fullscreen' ? 'fullscreen' : 'lower-third',
        overlayLanEnabled: !!state.overlayLanEnabled,
        overlayLanIp: state.overlayLanIp || '',
        stageScreenMode: state.stageScreenMode || 'auto',
        stageShowNext: state.stageShowNext !== false,
        stageShowClock: state.stageShowClock !== false,
        moduleOverrides: state.moduleOverrides || {},
        pinned: Array.isArray(state.pinned) ? state.pinned : [],
        history: (state.history || []).slice(0, 50),
        theme: Object.assign({}, state.theme, { bgImageDataUrl: null })
      };
      localStorage.setItem(LS_STATE_KEY, JSON.stringify(toSave));
      pushRemoteOperatorState(toSave);
    } catch (e) {
      // Ignore quota errors gracefully
    }
  }

  var api = {
    isDemoMode: isDemoMode,
    DEFAULT_THEME: DEFAULT_THEME,
    normalizeTheme: normalizeTheme,
    DEFAULT_HOTKEYS: DEFAULT_HOTKEYS,
    THEME_PRESETS: THEME_PRESETS,
    fetchCatalogMeta: fetchCatalogMeta,
    ensureModuleLoaded: ensureModuleLoaded,
    invalidateModuleCache: invalidateModuleCache,
    previewLocalFile: previewLocalFile,
    commitLocalFile: commitLocalFile,
    updateModuleMeta: updateModuleMeta,
    deleteModule: deleteModule,
    rescanModules: rescanModules,
    reorderModules: reorderModules,
    openBiblesFolder: openBiblesFolder,
    dismissFirstRunWelcome: dismissFirstRunWelcome,
    fetchOnlineCatalog: fetchOnlineCatalog,
    startOnlineInstall: startOnlineInstall,
    getOnlineInstallStatus: getOnlineInstallStatus,
    saveBackgroundImage: saveBackgroundImage,
    loadBackgroundImage: loadBackgroundImage,
    removeBackgroundImage: removeBackgroundImage,
    saveBackgroundVideo: saveBackgroundVideo,
    removeBackgroundVideo: removeBackgroundVideo,
    fetchSystemFonts: fetchSystemFonts,
    loadOperatorState: loadOperatorState,
    saveOperatorState: saveOperatorState,
    fetchRemoteOperatorState: fetchRemoteOperatorState
  };

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.BibleStore = api;
  }
})(typeof window !== 'undefined' ? window : null);
