(function () {
  'use strict';

  var stageShell = document.getElementById('stageShell');
  var stageRef = document.getElementById('stageRef');
  var stageHallStatus = document.getElementById('stageHallStatus');
  var stageClock = document.getElementById('stageClock');
  var stageMain = document.getElementById('stageMain');
  var stageVerseWrap = document.getElementById('stageVerseWrap');
  var stageVerseText = document.getElementById('stageVerseText');
  var stageNextBar = document.getElementById('stageNextBar');
  var stageNextRef = document.getElementById('stageNextRef');
  var stageNextText = document.getElementById('stageNextText');
  var stageFsHint = document.getElementById('stageFsHint');

  var Renderer = window.BibleApp && window.BibleApp.SlideRenderer;

  var currentLive = {
    reference: '',
    text: '',
    verses: [],
    translation: '',
    nextVerse: null,
    isBlack: false,
    isCleared: false
  };

  var currentStageCfg = {
    showNext: true,
    showClock: true
  };
  var currentDualLayout = 'stack';

  var cursorTimer = null;
  var fsHintTimer = null;
  var reconnectTimer = null;
  var es = null;

  function isDemoMode() {
    return !!(window.__BIBLE_DEMO__ || window.location.protocol === 'file:');
  }

  function isMacOs() {
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  }

  function applyUiLang(lang) {
    var I18n = window.BibleApp && window.BibleApp.I18n;
    if (!I18n) return;
    I18n.setLang(lang);
    document.title = I18n.t('stage.pageTitle');
    if (isMacOs() && stageFsHint) {
      stageFsHint.setAttribute('data-i18n-html', 'projector.fsHintMac');
    }
    I18n.applyDom(document);
  }

  function t(key, fallback) {
    var I18n = window.BibleApp && window.BibleApp.I18n;
    if (I18n && typeof I18n.t === 'function') {
      var val = I18n.t(key);
      if (val && val !== key) return val;
    }
    return fallback || key;
  }

  function formatTranslationLabel(tr) {
    return Renderer.formatTranslationLabel(tr);
  }

  function hasSlideContent(slide) {
    return Renderer.hasSlideContent(slide);
  }

  function buildVerseHtml(slide) {
    return Renderer.buildVerseHtml(slide, { dualLayout: currentDualLayout }, { noInlineTr: true });
  }

  function fitStageText() {
    if (!stageVerseWrap || !stageVerseText) return;
    if (!stageVerseText.textContent.trim()) return;

    var maxH = stageVerseWrap.clientHeight;
    var maxW = stageVerseWrap.clientWidth + 1;
    if (maxH <= 0 || maxW <= 0) return;

    var isDual = !!stageVerseText.querySelector('.dual-secondary-text');
    var isDualCols = isDual && stageVerseWrap.classList.contains('dual-layout-columns');
    var minFont = 16;
    var hardCap = isDualCols
      ? Math.max(minFont, Math.round(Math.min(maxH * 0.13, maxW * 0.042)))
      : (isDual
        ? Math.max(minFont, Math.round(Math.min(maxH * 0.115, maxW * 0.048)))
        : Math.max(minFont, Math.round(Math.min(maxH * 0.24, maxW * 0.085))));
    Renderer.binaryFitText(stageVerseText, Math.floor(maxH * 0.96), maxW, minFont, hardCap);
  }

  function updateClock() {
    if (!stageClock) return;
    stageClock.classList.toggle('hidden', !currentStageCfg.showClock);
    if (!currentStageCfg.showClock) return;
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');
    stageClock.textContent = hh + ':' + mm;
  }

  function renderStage() {
    var hasContent = hasSlideContent(currentLive);
    var isHallHidden = !!(currentLive.isBlack || currentLive.isCleared);

    if (stageShell) {
      stageShell.classList.toggle('is-hall-hidden', isHallHidden);
    }
    if (stageHallStatus) {
      if (currentLive.isBlack) {
        stageHallStatus.textContent = t('stage.hallBlack', 'ЗАЛ: ЧОРНИЙ ЕКРАН');
        stageHallStatus.classList.remove('hidden');
        stageHallStatus.classList.add('is-black');
      } else if (currentLive.isCleared) {
        stageHallStatus.textContent = t('stage.hallClear', 'ЗАЛ: ЛИШЕ ФОН');
        stageHallStatus.classList.remove('hidden', 'is-black');
      } else {
        stageHallStatus.textContent = '';
        stageHallStatus.classList.add('hidden');
        stageHallStatus.classList.remove('is-black');
      }
    }

    stageMain.classList.toggle('is-hidden', !hasContent);
    if (hasContent) {
      var trLabel = formatTranslationLabel(currentLive.translation);
      var refLabel = currentLive.reference
        ? (currentLive.reference + (trLabel ? ' ' + trLabel : ''))
        : '';
      if (currentLive.secondary && currentLive.secondary.reference) {
        var sTrLabel = formatTranslationLabel(currentLive.secondary.translation);
        refLabel += ' • ' + currentLive.secondary.reference + (sTrLabel ? ' ' + sTrLabel : '');
      }
      stageRef.textContent = refLabel;
      stageVerseText.innerHTML = buildVerseHtml(currentLive);
      fitStageText();
    } else {
      stageRef.textContent = '';
      stageVerseText.innerHTML = '';
    }

    var next = currentLive.nextVerse;
    var showNext = !!(hasContent && currentStageCfg.showNext && next && next.text);
    stageNextBar.classList.toggle('hidden', !showNext);
    if (showNext) {
      stageNextRef.textContent = next.reference || '';
      stageNextText.textContent = next.text || '';
    } else {
      stageNextRef.textContent = '';
      stageNextText.textContent = '';
    }

    updateClock();
    if (hasContent) {
      window.requestAnimationFrame(fitStageText);
    }
  }

  function applySnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (snap.stage && typeof snap.stage === 'object') {
      if ('showNext' in snap.stage) currentStageCfg.showNext = !!snap.stage.showNext;
      if ('showClock' in snap.stage) currentStageCfg.showClock = !!snap.stage.showClock;
    }
    if (snap.theme && typeof snap.theme === 'object') {
      currentDualLayout = snap.theme.dualLayout === 'columns' ? 'columns' : 'stack';
      stageVerseWrap.classList.toggle('dual-layout-columns', currentDualLayout === 'columns');
      stageVerseWrap.classList.toggle('hide-dual-divider', snap.theme.showDualDivider === false);
    }
    if (snap.live && typeof snap.live === 'object') {
      currentLive = Object.assign({}, currentLive, snap.live);
    }
    renderStage();
  }

  function fetchInitialSnapshot() {
    fetch('/api/live', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (snap) {
        if (snap) applySnapshot(snap);
      })
      .catch(function () {});
  }

  function connectStream() {
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (es) {
      try { es.close(); } catch (e) {}
      es = null;
    }
    try {
      es = new EventSource('/api/live-stream');
      es.onmessage = function (evt) {
        if (!evt || !evt.data) return;
        try {
          applySnapshot(JSON.parse(evt.data));
        } catch (e) {}
      };
      es.onerror = function () {
        if (es) {
          try { es.close(); } catch (e) {}
          es = null;
        }
        reconnectTimer = window.setTimeout(function () {
          fetchInitialSnapshot();
          connectStream();
        }, 2000);
      };
    } catch (e) {
      reconnectTimer = window.setTimeout(function () {
        fetchInitialSnapshot();
        connectStream();
      }, 2000);
    }
  }

  function isWindowFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement ||
      (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2));
  }

  function updateFullscreenHint() {
    if (fsHintTimer) {
      window.clearTimeout(fsHintTimer);
      fsHintTimer = null;
    }
    var isFs = isWindowFullscreen();
    if (stageFsHint) {
      stageFsHint.classList.toggle('hidden', isFs);
      if (!isFs) {
        fsHintTimer = window.setTimeout(function () {
          stageFsHint.classList.add('hidden');
        }, 4000);
      }
    }
  }

  function toggleFullscreen() {
    if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.toggle_stage_fullscreen === 'function') {
      window.pywebview.api.toggle_stage_fullscreen();
      window.setTimeout(function () {
        updateFullscreenHint();
        fitStageText();
      }, 150);
      return;
    }
    var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fsEl) {
      var el = document.documentElement;
      if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }

  function resetCursorTimer() {
    document.body.classList.remove('hide-cursor');
    if (cursorTimer) window.clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(function () {
      document.body.classList.add('hide-cursor');
    }, 2000);
  }

  stageShell.addEventListener('dblclick', toggleFullscreen);
  function onFullscreenChange() {
    updateFullscreenHint();
    window.setTimeout(fitStageText, 120);
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);
  document.addEventListener('keydown', function (evt) {
    if (evt.key === 'Escape') {
      if (isWindowFullscreen()) {
        evt.preventDefault();
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(function () {});
        } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        } else if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.toggle_stage_fullscreen === 'function') {
          window.pywebview.api.toggle_stage_fullscreen();
        }
      }
      return;
    }
    if (evt.key === 'F11') {
      evt.preventDefault();
      toggleFullscreen();
    }
  });
  document.addEventListener('mousemove', resetCursorTimer);
  document.addEventListener('mousedown', resetCursorTimer);
  window.addEventListener('resize', function () {
    updateFullscreenHint();
    fitStageText();
  });

  try {
    var I18n = window.BibleApp && window.BibleApp.I18n;
    if (I18n) {
      var savedRaw = localStorage.getItem('church-bible-operator-state');
      if (savedRaw) {
        var savedObj = JSON.parse(savedRaw);
        if (savedObj && savedObj.uiLang) I18n.setLang(savedObj.uiLang);
      }
      document.title = I18n.t('stage.pageTitle');
      if (isMacOs() && stageFsHint) {
        stageFsHint.setAttribute('data-i18n-html', 'projector.fsHintMac');
      }
      I18n.applyDom(document);
    }
  } catch (e) {}

  resetCursorTimer();
  updateFullscreenHint();
  updateClock();
  window.setInterval(updateClock, 1000);
  renderStage();
  if (isDemoMode() && window.BibleApp && window.BibleApp.SyncChannel) {
    var sync = window.BibleApp.SyncChannel.create('stage', function (payload) {
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'BROADCAST_SNAPSHOT') {
        if (payload.uiLang) applyUiLang(payload.uiLang);
        applySnapshot(payload.snapshot || payload);
      } else if (payload.type === 'UI_LANG_STATE') {
        if (payload.uiLang) applyUiLang(payload.uiLang);
      } else if (payload.type === 'CLOSE_STAGE') {
        window.close();
      }
    });
    window.addEventListener('beforeunload', function () {
      sync.send({ type: 'STAGE_CLOSED' });
    });
    sync.send({ type: 'STAGE_READY' });
  } else {
    fetchInitialSnapshot();
    connectStream();
  }
})();
