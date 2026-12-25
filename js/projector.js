(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var bgImageLayer = document.getElementById('bgImageLayer');
  var bgVideoLayer = document.getElementById('bgVideoLayer');
  var dimLayer = document.getElementById('dimLayer');
  var contentLayer = document.getElementById('contentLayer');
  var verseWrap = document.getElementById('verseWrap');
  var verseText = document.getElementById('verseText');
  var referenceBar = document.getElementById('referenceBar');
  var referenceText = document.getElementById('referenceText');
  var translationText = document.getElementById('translationText');
  var blackoutLayer = document.getElementById('blackoutLayer');
  var fullscreenHint = document.getElementById('fullscreenHint');

  var currentLive = {
    reference: '',
    text: '',
    verses: [],
    translation: '',
    isBlack: false,
    isCleared: false
  };

  var currentTheme = {
    bgColor: '#070b14',
    bgGradient: 'radial-gradient(ellipse at 50% 35%, #162238 0%, #070b14 75%)',
    textColor: '#f8fafc',
    refColor: '#93c5fd',
    bgImageDataUrl: null,
    bgVideoUrl: null,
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

  var currentHotkeys = {
    searchRef: 'KeyF',
    searchText: 'KeyS',
    sendLive: 'Enter',
    prevVerse: 'ArrowUp',
    nextVerse: 'ArrowDown',
    toggleBlack: 'KeyB',
    toggleClear: 'KeyC'
  };
  var currentArrowMode = 'both';
  var lastRenderedKey = '';
  var cursorTimer = null;
  var fadeTimer = null;
  var fsHintTimer = null;

  function clearFadeTimer() {
    if (fadeTimer) {
      window.clearTimeout(fadeTimer);
      fadeTimer = null;
    }
  }

  var Renderer = window.BibleApp && window.BibleApp.SlideRenderer;

  function escapeHtml(str) {
    return Renderer.escapeHtml(str);
  }

  function formatTranslationLabel(tr) {
    return Renderer.formatTranslationLabel(tr);
  }

  function buildVerseHtml(slide) {
    return Renderer.buildVerseHtml(slide, currentTheme);
  }

  function applyRefDisplay() {
    Renderer.applyRefDisplay(currentLive, currentTheme, referenceBar, referenceText, translationText);
  }

  function fitText() {
    if (!verseWrap || !verseText) return;
    if (!verseText.textContent.trim()) return;

    var isDual = !!verseText.querySelector('.dual-secondary-text');
    var isDualCols = isDual && contentLayer.classList.contains('dual-layout-columns');
    var stageH = stage.clientHeight || window.innerHeight || 720;
    var refSizeBase = Number(currentTheme.refSize) || 50;
    var refPx = Math.max(14, Math.round((refSizeBase / 1080) * stageH));
    var hasRefBar = !!(referenceBar && referenceBar.style.display !== 'none' && referenceText);

    if (hasRefBar) {
      referenceText.style.fontSize = refPx + 'px';
      if (translationText) translationText.style.fontSize = Math.max(12, Math.round(refPx * 0.84)) + 'px';
    }

    var maxH = verseWrap.clientHeight;
    var maxW = verseWrap.clientWidth + 1;
    if (maxH <= 0 || maxW <= 0) return;

    var minFont = 14;
    var maxFontBase = Number(currentTheme.maxFontSize) || 84;
    var cap = Math.max(minFont, Math.round((maxFontBase / 1080) * stageH));
    if (isDualCols) cap = Math.max(minFont, Math.round(cap * 0.86));
    else if (isDual) cap = Math.max(minFont, Math.round(cap * 0.88));

    var targetH = Math.floor(maxH * 0.94);
    Renderer.binaryFitText(verseText, targetH, maxW, minFont, cap);
  }

  function isLightColor(hex) {
    return Renderer.isLightColor(hex);
  }

  function updateReferenceSize() {
    if (!stage || !referenceText || !translationText) return;
    var stageH = stage.clientHeight || window.innerHeight || 720;
    var refSizeBase = Number(currentTheme.refSize) || 50;
    var refPx = Math.max(14, Math.round((refSizeBase / 1080) * stageH));
    var trPx = Math.max(12, Math.round(refPx * 0.84));
    referenceText.style.fontSize = refPx + 'px';
    translationText.style.fontSize = trPx + 'px';
  }

  function applyTheme(theme) {
    if (!theme) return;
    var merged = Object.assign({}, currentTheme, theme);
    if (theme.maxFontSize == null && theme.fontScale != null) {
      merged.maxFontSize = Math.max(44, Math.min(120, Math.round(84 * Number(theme.fontScale))));
    }
    if (theme.refSize == null && theme.refScale != null) {
      merged.refSize = Math.max(30, Math.min(72, Math.round(50 * Number(theme.refScale))));
    }
    if (theme.refAlign == null && theme.refPosition != null) {
      merged.refAlign = (theme.refPosition === 'top' || theme.refPosition === 'bottom-center') ? 'center' : 'right';
    }
    if (theme.refVPos == null && theme.refPosition != null) {
      merged.refVPos = (theme.refPosition === 'top') ? 'top' : 'bottom';
    }
    merged.fontWeight = (String(merged.fontWeight || '600') === '400') ? '400' : '600';
    merged.paddingPct = (Number(merged.paddingPct) === 4) ? 4 : 7;
    currentTheme = merged;

    var hasVideoBg = !!currentTheme.bgVideoUrl;
    var hasImageBg = !hasVideoBg && !!currentTheme.bgImageDataUrl;
    var isLightBg = !hasVideoBg && !hasImageBg && isLightColor(currentTheme.bgColor);
    stage.style.backgroundColor = currentTheme.bgColor || '#070b14';
    stage.style.backgroundImage = (hasVideoBg || hasImageBg) ? 'none' : (currentTheme.bgGradient || 'none');

    if (bgVideoLayer) {
      if (hasVideoBg) {
        var desiredSrc = String(currentTheme.bgVideoUrl);
        if (bgVideoLayer.getAttribute('data-src') !== desiredSrc) {
          bgVideoLayer.setAttribute('data-src', desiredSrc);
          bgVideoLayer.src = desiredSrc;
          bgVideoLayer.muted = true;
          bgVideoLayer.loop = true;
          bgVideoLayer.play().catch(function () {});
        }
        bgVideoLayer.classList.add('has-video');
      } else {
        if (bgVideoLayer.getAttribute('data-src')) {
          bgVideoLayer.pause();
          bgVideoLayer.removeAttribute('src');
          bgVideoLayer.removeAttribute('data-src');
          bgVideoLayer.load();
        }
        bgVideoLayer.classList.remove('has-video');
      }
    }

    if (hasImageBg) {
      bgImageLayer.style.backgroundImage = 'url("' + currentTheme.bgImageDataUrl + '")';
      bgImageLayer.classList.add('has-image');
      dimLayer.style.background = 'rgba(0, 0, 0, ' + (currentTheme.dimOpacity != null ? currentTheme.dimOpacity : 0.55) + ')';
    } else if (hasVideoBg) {
      bgImageLayer.style.backgroundImage = 'none';
      bgImageLayer.classList.remove('has-image');
      dimLayer.style.background = 'rgba(0, 0, 0, ' + (currentTheme.dimOpacity != null ? currentTheme.dimOpacity : 0.55) + ')';
    } else {
      bgImageLayer.style.backgroundImage = 'none';
      bgImageLayer.classList.remove('has-image');
      dimLayer.style.background = isLightBg
        ? 'rgba(0, 0, 0, 0)'
        : 'rgba(0, 0, 0, ' + Math.max(0, (currentTheme.dimOpacity != null ? currentTheme.dimOpacity : 0.55) * 0.35) + ')';
    }

    contentLayer.classList.toggle('light-slide', isLightBg);

    verseText.style.color = currentTheme.textColor || '#f8fafc';
    verseText.style.fontWeight = String(currentTheme.fontWeight || '600');
    verseText.style.lineHeight = String(currentTheme.lineHeight || 1.32);
    referenceText.style.color = currentTheme.refColor || '#93c5fd';
    translationText.style.color = currentTheme.refColor || '#93c5fd';

    var pad = Number(currentTheme.paddingPct);
    if (!pad || pad < 1) pad = 7;
    contentLayer.style.padding = Math.max(2, pad - 1) + '% ' + pad + '%';

    var ms = (currentTheme.transitionMs != null) ? Number(currentTheme.transitionMs) : 240;
    verseText.style.transitionDuration = ms + 'ms';
    referenceBar.style.transitionDuration = ms + 'ms';
    contentLayer.style.transitionDuration = Math.round(ms * 1.2) + 'ms';
    blackoutLayer.style.transitionDuration = Math.round(ms * 1.2) + 'ms';

    updateReferenceSize();

    Renderer.applyFontFamily(contentLayer, currentTheme.fontFamily);
    contentLayer.classList.remove('align-left', 'align-center', 'align-right');
    var tAlign = (currentTheme.textAlign === 'left' || currentTheme.textAlign === 'right') ? currentTheme.textAlign : 'center';
    contentLayer.classList.add('align-' + tAlign);

    contentLayer.classList.remove('ref-bottom-right', 'ref-bottom-center', 'ref-top', 'ref-v-top', 'ref-v-bottom', 'ref-h-left', 'ref-h-center', 'ref-h-right');
    contentLayer.classList.add('ref-v-' + (currentTheme.refVPos === 'top' ? 'top' : 'bottom'));
    var rAlign = (currentTheme.refAlign === 'left' || currentTheme.refAlign === 'center') ? currentTheme.refAlign : 'right';
    contentLayer.classList.add('ref-h-' + rAlign);

    contentLayer.style.setProperty('--secondary-scale', '1');
    contentLayer.style.setProperty('--dual-end-tr-scale', String(Number(currentTheme.dualTrScale) || 0.7));
    contentLayer.style.setProperty('--slide-ref-color', currentTheme.refColor || '#93c5fd');
    contentLayer.classList.toggle('dual-layout-columns', currentTheme.dualLayout === 'columns');
    contentLayer.classList.toggle('hide-dual-divider', currentTheme.showDualDivider === false);
    var secStyle = ['dim', 'warm', 'italic', 'same'].indexOf(currentTheme.secondaryStyle) !== -1
      ? currentTheme.secondaryStyle
      : 'dim';
    contentLayer.classList.remove('sec-style-dim', 'sec-style-warm', 'sec-style-italic', 'sec-style-same');
    contentLayer.classList.add('sec-style-' + secStyle);

    var hasLiveText = !!(currentLive && (currentLive.reference || currentLive.text || (currentLive.verses && currentLive.verses.length)));
    var effectiveBlack = !!currentLive.isBlack || (!!currentTheme.clearToBlack && (!!currentLive.isCleared || !hasLiveText));
    blackoutLayer.classList.toggle('active', effectiveBlack);
    contentLayer.classList.toggle('is-cleared', !!(currentLive.isCleared || effectiveBlack));

    if (bgVideoLayer && hasVideoBg) {
      if (effectiveBlack) bgVideoLayer.pause();
      else bgVideoLayer.play().catch(function () {});
    }

    var hasLiveContent = !!(currentLive && (currentLive.reference || currentLive.text || (currentLive.verses && currentLive.verses.length)));
    if (hasLiveContent) {
      verseText.innerHTML = buildVerseHtml(currentLive);
      applyRefDisplay();
    } else {
      var isDualSlide = !!(currentLive && currentLive.secondary && currentLive.secondary.text);
      translationText.style.display = (!isDualSlide && currentTheme.showTranslation) ? 'inline' : 'none';
    }
    fitText();
  }

  function renderLive(state) {
    if (!state) return;
    currentLive = Object.assign({}, currentLive, state);

    var hasContent = !!(currentLive.reference || currentLive.text || (currentLive.verses && currentLive.verses.length));
    var effectiveBlack = !!currentLive.isBlack || (!!currentTheme.clearToBlack && (!!currentLive.isCleared || !hasContent));
    blackoutLayer.classList.toggle('active', effectiveBlack);
    contentLayer.classList.toggle('is-cleared', !!(currentLive.isCleared || effectiveBlack));
    contentLayer.classList.toggle('is-empty', !hasContent);

    if (bgVideoLayer && currentTheme.bgVideoUrl) {
      if (effectiveBlack) bgVideoLayer.pause();
      else bgVideoLayer.play().catch(function () {});
    }

    var renderKey = JSON.stringify({
      ref: currentLive.reference,
      text: currentLive.text,
      verses: currentLive.verses,
      tr: currentLive.translation,
      sec: currentLive.secondary || null
    });

    if (renderKey === lastRenderedKey) {
      return;
    }
    lastRenderedKey = renderKey;
    clearFadeTimer();

    if (!hasContent) {
      verseText.classList.remove('fading');
      referenceBar.classList.remove('fading');
      verseText.innerHTML = '';
      referenceBar.style.display = '';
      referenceText.textContent = '';
      translationText.textContent = '';
      return;
    }

    var ms = (currentTheme.transitionMs != null) ? Number(currentTheme.transitionMs) : 240;
    if (ms <= 0) {
      verseText.innerHTML = buildVerseHtml(currentLive);
      applyRefDisplay();
      fitText();
      verseText.classList.remove('fading');
      referenceBar.classList.remove('fading');
      return;
    }

    // Smooth cross-fade
    verseText.classList.add('fading');
    referenceBar.classList.add('fading');

    fadeTimer = window.setTimeout(function () {
      fadeTimer = null;
      verseText.innerHTML = buildVerseHtml(currentLive);
      applyRefDisplay();
      fitText();
      verseText.classList.remove('fading');
      referenceBar.classList.remove('fading');
    }, Math.max(40, Math.round(ms * 0.45)));
  }

  // Fullscreen hint management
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
    fullscreenHint.classList.toggle('hidden', isFs);
    if (!isFs) {
      fsHintTimer = window.setTimeout(function () {
        fullscreenHint.classList.add('hidden');
      }, 4000);
    }
  }

  function isMacOs() {
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  }

  function toggleFullscreen() {
    if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.toggle_projector_fullscreen === 'function') {
      window.pywebview.api.toggle_projector_fullscreen();
      window.setTimeout(function () {
        updateFullscreenHint();
        updateReferenceSize();
        fitText();
      }, 150);
      return;
    }
    var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fsEl) {
      var el = document.documentElement;
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(function () {});
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }

  stage.addEventListener('dblclick', toggleFullscreen);
  function onFullscreenChange() {
    updateFullscreenHint();
    window.setTimeout(fitText, 120);
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  // Auto-hide mouse cursor after 2s idle
  function resetCursorTimer() {
    document.body.classList.remove('hide-cursor');
    if (cursorTimer) window.clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(function () {
      document.body.classList.add('hide-cursor');
    }, 2000);
  }
  document.addEventListener('mousemove', resetCursorTimer);
  document.addEventListener('mousedown', resetCursorTimer);
  resetCursorTimer();

  window.addEventListener('resize', function () {
    updateFullscreenHint();
    var ms = (currentTheme.transitionMs != null) ? Number(currentTheme.transitionMs) : 240;
    verseText.style.transitionDuration = ms + 'ms';
    referenceBar.style.transitionDuration = ms + 'ms';
    contentLayer.style.transitionDuration = Math.round(ms * 1.2) + 'ms';
    blackoutLayer.style.transitionDuration = Math.round(ms * 1.2) + 'ms';

    updateReferenceSize();
    fitText();
  });

  function applyUiLang(lang) {
    var I18n = window.BibleApp && window.BibleApp.I18n;
    if (!I18n) return;
    I18n.setLang(lang);
    document.title = I18n.t('projector.pageTitle');
    if (isMacOs() && fullscreenHint) {
      fullscreenHint.setAttribute('data-i18n-html', 'projector.fsHintMac');
    }
    I18n.applyDom(document);
  }

  // Sync channel
  var sync = window.BibleApp.SyncChannel.create('projector', function (payload) {
    if (!payload || !payload.type) return;
    if (payload.type === 'LIVE_STATE') {
      renderLive(payload.state);
    } else if (payload.type === 'THEME_STATE') {
      applyTheme(payload.theme);
    } else if (payload.type === 'UI_LANG_STATE') {
      applyUiLang(payload.uiLang);
    } else if (payload.type === 'HOTKEYS_STATE') {
      if (payload.hotkeys) currentHotkeys = Object.assign({}, currentHotkeys, payload.hotkeys);
      if (payload.arrowMode) currentArrowMode = payload.arrowMode;
    } else if (payload.type === 'FULL_SYNC') {
      if (payload.uiLang) applyUiLang(payload.uiLang);
      if (payload.theme) applyTheme(payload.theme);
      if (payload.state) renderLive(payload.state);
      if (payload.hotkeys) currentHotkeys = Object.assign({}, currentHotkeys, payload.hotkeys);
      if (payload.arrowMode) currentArrowMode = payload.arrowMode;
    } else if (payload.type === 'PING') {
      sync.send({ type: 'PONG' });
    } else if (payload.type === 'CLOSE_PROJECTOR') {
      window.close();
    }
  });

  // Forward hotkeys back to operator when projector window has focus
  function isPrevKey(evt) {
    var b = currentHotkeys.prevVerse;
    var code = evt.code || '';
    if (b === 'ArrowUp' || b === 'ArrowLeft') {
      if (evt.ctrlKey || evt.altKey || evt.metaKey || evt.shiftKey) return false;
      if (currentArrowMode === 'vertical') return code === 'ArrowUp';
      if (currentArrowMode === 'horizontal') return code === 'ArrowLeft';
      return code === 'ArrowUp' || code === 'ArrowLeft';
    }
    return matchesHotkey(evt, b);
  }

  function isNextKey(evt) {
    var b = currentHotkeys.nextVerse;
    var code = evt.code || '';
    if (b === 'ArrowDown' || b === 'ArrowRight') {
      if (evt.ctrlKey || evt.altKey || evt.metaKey || evt.shiftKey) return false;
      if (currentArrowMode === 'vertical') return code === 'ArrowDown';
      if (currentArrowMode === 'horizontal') return code === 'ArrowRight';
      return code === 'ArrowDown' || code === 'ArrowRight';
    }
    return matchesHotkey(evt, b);
  }

  window.addEventListener('beforeunload', function () {
    sync.send({ type: 'PROJECTOR_CLOSED' });
  });

  function matchesHotkey(evt, binding) {
    if (!evt || !binding) return false;
    var parts = String(binding).split('+');
    var needCtrl = false;
    var needAlt = false;
    var needShift = false;
    var baseCode = parts[parts.length - 1];
    for (var i = 0; i < parts.length - 1; i++) {
      if (parts[i] === 'Ctrl') needCtrl = true;
      else if (parts[i] === 'Alt') needAlt = true;
      else if (parts[i] === 'Shift') needShift = true;
    }
    if ((evt.ctrlKey || evt.metaKey) !== needCtrl) return false;
    if (!!evt.altKey !== needAlt) return false;
    if (!!evt.shiftKey !== needShift) return false;
    var code = evt.code || '';
    if (baseCode === 'Enter' && code === 'NumpadEnter') return true;
    return code === baseCode;
  }

  document.addEventListener('keydown', function (evt) {
    if (evt.key === 'Escape') {
      if (isWindowFullscreen()) {
        evt.preventDefault();
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(function () {});
        } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        } else if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.toggle_projector_fullscreen === 'function') {
          window.pywebview.api.toggle_projector_fullscreen();
        }
      }
      return;
    }
    if (evt.key === 'F11') {
      evt.preventDefault();
      toggleFullscreen();
      return;
    }
    if (isNextKey(evt)) {
      evt.preventDefault();
      sync.send({ type: 'REMOTE_KEY', action: 'NEXT' });
    } else if (isPrevKey(evt)) {
      evt.preventDefault();
      sync.send({ type: 'REMOTE_KEY', action: 'PREV' });
    } else if (matchesHotkey(evt, currentHotkeys.toggleBlack)) {
      evt.preventDefault();
      sync.send({ type: 'REMOTE_KEY', action: 'TOGGLE_BLACK' });
    } else if (matchesHotkey(evt, currentHotkeys.toggleClear)) {
      evt.preventDefault();
      sync.send({ type: 'REMOTE_KEY', action: 'TOGGLE_CLEAR' });
    }
  });

  // Notify operator that projector is ready
  try {
    var savedRaw = localStorage.getItem('church-bible-operator-state');
    if (savedRaw) {
      var savedObj = JSON.parse(savedRaw);
      if (savedObj && savedObj.uiLang) applyUiLang(savedObj.uiLang);
      else applyUiLang('uk');
    } else {
      applyUiLang('uk');
    }
  } catch (e) {
    applyUiLang('uk');
  }
  updateFullscreenHint();
  applyTheme(currentTheme);
  sync.send({ type: 'PROJECTOR_READY' });
})();
