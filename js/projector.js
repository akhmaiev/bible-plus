(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var bgImageLayer = document.getElementById('bgImageLayer');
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
    dimOpacity: 0.55,
    fontFamily: 'sans',
    fontScale: 1.0,
    refScale: 1.0,
    fontWeight: '600',
    lineHeight: 1.32,
    paddingPct: 7,
    transitionMs: 240,
    textAlign: 'center',
    refPosition: 'bottom-right',
    showTranslation: true,
    secondaryScale: 1,
    secondaryStyle: 'dim',
    dualRefMode: 'smart'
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

  function clearFadeTimer() {
    if (fadeTimer) {
      window.clearTimeout(fadeTimer);
      fadeTimer = null;
    }
  }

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

  function getDualRefMode() {
    var m = currentTheme && currentTheme.dualRefMode;
    return (m === 'under-each' || m === 'bottom-combined' || m === 'smart') ? m : 'smart';
  }

  function hasDualNumberDiff(slide) {
    if (!slide || !slide.secondary) return false;
    var chDiff = slide.secondary.chapter != null && slide.chapter != null && Number(slide.secondary.chapter) !== Number(slide.chapter);
    var vDiff = slide.secondary.verse != null && slide.verseStart != null && Number(slide.secondary.verse) !== Number(slide.verseStart);
    var pEnd = slide.verseEnd != null ? Number(slide.verseEnd) : Number(slide.verseStart);
    var sEnd = slide.secondary.verseEnd != null ? Number(slide.secondary.verseEnd) : Number(slide.secondary.verse);
    var endDiff = !isNaN(pEnd) && !isNaN(sEnd) && sEnd !== pEnd;
    return chDiff || vDiff || endDiff;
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
      var mode = getDualRefMode();
      var diff = hasDualNumberDiff(slide);
      var pTr = formatTranslationLabel(slide.translation);
      var sTr = formatTranslationLabel(slide.secondary.translation);
      var pInline = '';
      var sInline = '';
      if (mode === 'under-each' || (mode === 'smart' && diff)) {
        pInline = '<div class="dual-inline-ref">' + escapeHtml(slide.reference || '') +
          ' <span class="dual-inline-tr">' + escapeHtml(pTr) + '</span></div>';
        sInline = '<div class="dual-inline-ref dual-inline-ref-sec">' + escapeHtml(slide.secondary.reference || '') +
          ' <span class="dual-inline-tr">' + escapeHtml(sTr) + '</span></div>';
      } else if (mode === 'smart') {
        pInline = '<div class="dual-inline-ref"><span class="dual-inline-tr">' + escapeHtml(pTr) + '</span></div>';
        sInline = '<div class="dual-inline-ref dual-inline-ref-sec"><span class="dual-inline-tr">' + escapeHtml(sTr) + '</span></div>';
      }
      return '<div class="dual-primary-text">' + primaryHtml + '</div>' +
        pInline +
        '<div class="dual-divider" aria-hidden="true"></div>' +
        '<div class="dual-secondary-text">' + escapeHtml(slide.secondary.text) + '</div>' +
        sInline;
    }
    return primaryHtml;
  }

  function applyRefDisplay() {
    var hasContent = !!(currentLive && (currentLive.reference || currentLive.text || (currentLive.verses && currentLive.verses.length)));
    if (!hasContent) {
      referenceBar.style.display = '';
      referenceText.textContent = '';
      translationText.textContent = '';
      return;
    }
    if (currentLive.secondary && currentLive.secondary.text) {
      var mode = getDualRefMode();
      var diff = hasDualNumberDiff(currentLive);
      var pTr = formatTranslationLabel(currentLive.translation);
      var sTr = formatTranslationLabel(currentLive.secondary.translation);
      if (mode === 'under-each' || (mode === 'smart' && diff)) {
        referenceBar.style.display = 'none';
        referenceText.textContent = '';
        translationText.textContent = '';
        translationText.style.display = 'none';
      } else if (mode === 'smart') {
        referenceBar.style.display = '';
        referenceText.textContent = currentLive.reference || '';
        translationText.textContent = '';
        translationText.style.display = 'none';
      } else {
        referenceBar.style.display = '';
        referenceText.innerHTML = escapeHtml(currentLive.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(pTr) + '</span>' +
          '<span class="slide-ref-dot">•</span>' +
          escapeHtml(currentLive.secondary.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(sTr) + '</span>';
        translationText.textContent = '';
        translationText.style.display = 'none';
      }
    } else {
      referenceBar.style.display = '';
      referenceText.textContent = currentLive.reference || '';
      translationText.textContent = formatTranslationLabel(currentLive.translation);
      translationText.style.display = currentTheme.showTranslation ? 'inline' : 'none';
    }
  }

  function fitText(pass) {
    if (!verseWrap || !verseText) return;
    if (!verseText.textContent.trim()) return;

    var maxH = verseWrap.clientHeight;
    var maxW = verseWrap.clientWidth + 1;
    if (maxH <= 0 || maxW <= 0) return;

    var scale = Number(currentTheme.fontScale) || 1.0;
    var minFont = 14;

    function binaryFit(targetH, cap) {
      var low = minFont;
      var high = Math.max(minFont, cap);
      var best = minFont;
      while (low <= high) {
        var mid = Math.floor((low + high) / 2);
        verseText.style.fontSize = mid + 'px';
        if (verseText.scrollHeight <= targetH && verseText.scrollWidth <= maxW) {
          best = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      return best;
    }

    var baseCap = Math.round(Math.min(maxH * 0.15, maxW * 0.055));
    var fitAt100 = binaryFit(Math.floor(maxH * 0.74), baseCap);

    var hardCap = Math.round(Math.min(maxH * 0.42, maxW * 0.15));
    var hardMaxFit = binaryFit(Math.floor(maxH * 0.98), hardCap);

    var desired = Math.round(fitAt100 * scale);
    var finalSize = Math.max(minFont, Math.min(hardMaxFit, desired));
    verseText.style.fontSize = finalSize + 'px';

    if (referenceBar && referenceBar.style.display !== 'none' && referenceText) {
      var rScale = Number(currentTheme.refScale) || 1.0;
      var stageW = stage.clientWidth || window.innerWidth || 1280;
      var maxRefPx = Math.round(stageW * 0.044 * rScale);
      var refPx = Math.max(14, Math.min(maxRefPx, Math.round(finalSize * 0.68 * rScale)));
      var trPx = Math.max(12, Math.round(refPx * 0.84));
      var prevRefPx = parseFloat(referenceText.style.fontSize) || 0;
      referenceText.style.fontSize = refPx + 'px';
      if (translationText) translationText.style.fontSize = trPx + 'px';
      if (!pass && Math.abs(refPx - prevRefPx) > 2) {
        fitText(1);
      }
    }
  }

  function isLightColor(hex) {
    var m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return false;
    var r = parseInt(m[1].substr(0, 2), 16) / 255;
    var g = parseInt(m[1].substr(2, 2), 16) / 255;
    var b = parseInt(m[1].substr(4, 2), 16) / 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 0.65;
  }

  function updateReferenceSize() {
    if (!stage || !referenceText || !translationText) return;
    var stageW = stage.clientWidth || window.innerWidth || 1280;
    var refScale = Number(currentTheme.refScale) || 1.0;
    var refPx = Math.max(16, Math.round(stageW * 0.038 * refScale));
    var trPx = Math.max(13, Math.round(refPx * 0.82));
    referenceText.style.fontSize = refPx + 'px';
    translationText.style.fontSize = trPx + 'px';
  }

  function applyTheme(theme) {
    if (!theme) return;
    currentTheme = Object.assign({}, currentTheme, theme);

    var isLightBg = !currentTheme.bgImageDataUrl && isLightColor(currentTheme.bgColor);
    stage.style.backgroundColor = currentTheme.bgColor || '#070b14';
    stage.style.backgroundImage = currentTheme.bgImageDataUrl ? 'none' : (currentTheme.bgGradient || 'none');

    if (currentTheme.bgImageDataUrl) {
      bgImageLayer.style.backgroundImage = 'url("' + currentTheme.bgImageDataUrl + '")';
      bgImageLayer.classList.add('has-image');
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

    var fontId = ['sans', 'verdana', 'calibri', 'serif'].indexOf(currentTheme.fontFamily) !== -1
      ? currentTheme.fontFamily
      : 'sans';
    contentLayer.classList.remove('font-sans', 'font-verdana', 'font-calibri', 'font-serif');
    contentLayer.classList.add('font-' + fontId);
    contentLayer.classList.toggle('align-left', currentTheme.textAlign === 'left');
    contentLayer.classList.toggle('align-center', currentTheme.textAlign !== 'left');

    contentLayer.classList.remove('ref-bottom-right', 'ref-bottom-center', 'ref-top');
    contentLayer.classList.add('ref-' + (currentTheme.refPosition || 'bottom-right'));

    var secScale = Number(currentTheme.secondaryScale);
    if (!secScale || secScale < 0.5) secScale = 1;
    contentLayer.style.setProperty('--secondary-scale', String(secScale));
    contentLayer.style.setProperty('--slide-ref-color', currentTheme.refColor || '#93c5fd');
    contentLayer.style.setProperty('--ref-scale', String(Number(currentTheme.refScale) || 1.0));
    var secStyle = ['dim', 'warm', 'italic', 'same'].indexOf(currentTheme.secondaryStyle) !== -1
      ? currentTheme.secondaryStyle
      : 'dim';
    contentLayer.classList.remove('sec-style-dim', 'sec-style-warm', 'sec-style-italic', 'sec-style-same');
    contentLayer.classList.add('sec-style-' + secStyle);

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

    blackoutLayer.classList.toggle('active', !!currentLive.isBlack);
    contentLayer.classList.toggle('is-cleared', !!(currentLive.isCleared || currentLive.isBlack));

    var hasContent = !!(currentLive.reference || currentLive.text || (currentLive.verses && currentLive.verses.length));
    contentLayer.classList.toggle('is-empty', !hasContent);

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
  function updateFullscreenHint() {
    var isFs = !!(document.fullscreenElement || document.webkitFullscreenElement ||
      (window.innerHeight >= screen.height - 2 && window.innerWidth >= screen.width - 2));
    fullscreenHint.classList.toggle('hidden', isFs);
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
    if (!document.fullscreenElement) {
      var el = document.documentElement;
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(function () {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  stage.addEventListener('dblclick', toggleFullscreen);
  document.addEventListener('fullscreenchange', function () {
    updateFullscreenHint();
    window.setTimeout(fitText, 120);
  });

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
    }
  } catch (e) {}
  updateFullscreenHint();
  applyTheme(currentTheme);
  sync.send({ type: 'PROJECTOR_READY' });
})();
