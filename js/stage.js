(function () {
  'use strict';

  var stageShell = document.getElementById('stageShell');
  var stageRef = document.getElementById('stageRef');
  var stageClock = document.getElementById('stageClock');
  var stageMain = document.getElementById('stageMain');
  var stageVerseWrap = document.getElementById('stageVerseWrap');
  var stageVerseText = document.getElementById('stageVerseText');
  var stageNextBar = document.getElementById('stageNextBar');
  var stageNextRef = document.getElementById('stageNextRef');
  var stageNextText = document.getElementById('stageNextText');
  var stageFsHint = document.getElementById('stageFsHint');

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

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTranslationLabel(tr) {
    var s = String(tr || '').trim();
    if (!s) return '';
    if (s.charAt(0) === '(' && s.charAt(s.length - 1) === ')') return s;
    return '(' + s + ')';
  }

  function hasSlideContent(slide) {
    return !!(slide && (slide.reference || slide.text || (Array.isArray(slide.verses) && slide.verses.length)));
  }

  function buildVerseHtml(slide) {
    var primaryHtml = '';
    if (Array.isArray(slide.verses) && slide.verses.length > 1) {
      var parts = [];
      for (var i = 0; i < slide.verses.length; i++) {
        var v = slide.verses[i];
        if (i > 0) {
          var prevNum = Number(slide.verses[i - 1].verse);
          var curNum = Number(v.verse);
          if (!isNaN(prevNum) && !isNaN(curNum) && curNum > prevNum + 1) {
            parts.push('<span class="verse-gap-ellipsis">...</span>');
          }
        }
        parts.push('<span class="verse-num-sup">' + escapeHtml(v.verse) + '</span>' + escapeHtml(v.text));
      }
      primaryHtml = parts.join(' ');
    } else if (Array.isArray(slide.verses) && slide.verses.length === 1) {
      primaryHtml = escapeHtml(slide.verses[0].text);
    } else {
      primaryHtml = escapeHtml(slide.text || '');
    }

    if (slide && slide.secondary && slide.secondary.text) {
      return '<div class="dual-layout">' +
        '<div class="dual-col dual-col-primary"><div class="dual-primary-text">' + primaryHtml + '</div></div>' +
        '<div class="dual-divider" aria-hidden="true"></div>' +
        '<div class="dual-col dual-col-secondary"><div class="dual-secondary-text">' + escapeHtml(slide.secondary.text) + '</div></div>' +
        '</div>';
    }
    return primaryHtml;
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
    var low = minFont;
    var high = hardCap;
    var best = minFont;

    while (low <= high) {
      var mid = Math.floor((low + high) / 2);
      stageVerseText.style.fontSize = mid + 'px';
      if (stageVerseText.scrollHeight <= Math.floor(maxH * 0.96) && stageVerseText.scrollWidth <= maxW) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    stageVerseText.style.fontSize = best + 'px';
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
    var isVisible = hasContent && !currentLive.isBlack && !currentLive.isCleared;

    stageMain.classList.toggle('is-hidden', !isVisible);
    if (isVisible) {
      var trLabel = formatTranslationLabel(currentLive.translation);
      stageRef.textContent = currentLive.reference
        ? (currentLive.reference + (trLabel ? ' ' + trLabel : ''))
        : '';
      stageVerseText.innerHTML = buildVerseHtml(currentLive);
      fitStageText();
    } else {
      stageRef.textContent = '';
      stageVerseText.innerHTML = '';
    }

    var next = currentLive.nextVerse;
    var showNext = !!(isVisible && currentStageCfg.showNext && next && next.text);
    stageNextBar.classList.toggle('hidden', !showNext);
    if (showNext) {
      stageNextRef.textContent = next.reference || '';
      stageNextText.textContent = next.text || '';
    } else {
      stageNextRef.textContent = '';
      stageNextText.textContent = '';
    }

    updateClock();
    if (isVisible) {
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
    if (!document.fullscreenElement) {
      var el = document.documentElement;
      if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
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
  document.addEventListener('fullscreenchange', function () {
    updateFullscreenHint();
    window.setTimeout(fitStageText, 120);
  });
  document.addEventListener('keydown', function (evt) {
    if (evt.key === 'Escape') {
      if (isWindowFullscreen()) {
        evt.preventDefault();
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(function () {});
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
      I18n.applyDom(document);
    }
  } catch (e) {}

  resetCursorTimer();
  updateFullscreenHint();
  updateClock();
  window.setInterval(updateClock, 1000);
  renderStage();
  fetchInitialSnapshot();
  connectStream();
})();
