(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search || '');
  var isPreview = params.get('preview') === '1';

  var previewBadge = document.getElementById('previewBadge');
  var overlayRoot = document.getElementById('overlayRoot');
  var overlayBox = document.getElementById('overlayBox');
  var overlayVerseWrap = document.getElementById('overlayVerseWrap');
  var overlayVerseText = document.getElementById('overlayVerseText');
  var overlayRefBar = document.getElementById('overlayRefBar');
  var overlayRefText = document.getElementById('overlayRefText');
  var overlayTrText = document.getElementById('overlayTrText');

  var currentLive = {
    reference: '',
    text: '',
    verses: [],
    translation: '',
    isBlack: false,
    isCleared: false
  };

  var currentTheme = {
    textColor: '#f8fafc',
    refColor: '#93c5fd',
    accentColor: '#60a5fa',
    fontFamily: 'sans',
    maxFontSize: 84,
    refSize: 50,
    fontWeight: '600',
    lineHeight: 1.32,
    transitionMs: 420,
    textAlign: 'center',
    refAlign: 'right',
    refVPos: 'bottom',
    showTranslation: true,
    showDualTranslation: true,
    dualTrScale: 0.7,
    showDualDivider: true,
    secondaryScale: 1,
    secondaryStyle: 'warm',
    dualRefMode: 'bottom-combined',
    dualLayout: 'stack'
  };

  var currentLayout = 'lower-third';
  var lastRenderedKey = '';
  var fadeTimer = null;
  var reconnectTimer = null;
  var es = null;

  function t(key, fallback) {
    var I18n = window.BibleApp && window.BibleApp.I18n;
    if (I18n && typeof I18n.t === 'function') {
      var val = I18n.t(key);
      if (val && val !== key) return val;
    }
    return fallback || key;
  }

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

  function isDarkColor(hex) {
    var m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return false;
    var r = parseInt(m[1].substr(0, 2), 16) / 255;
    var g = parseInt(m[1].substr(2, 2), 16) / 255;
    var b = parseInt(m[1].substr(4, 2), 16) / 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) < 0.45;
  }

  function getDualRefMode() {
    var m = currentTheme && currentTheme.dualRefMode;
    return (m === 'inline-end' || m === 'smart') ? 'inline-end' : 'bottom-combined';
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

  function hasSlideContent(slide) {
    return !!(slide && (slide.reference || slide.text || (Array.isArray(slide.verses) && slide.verses.length)));
  }

  function getDisplaySlide() {
    if (hasSlideContent(currentLive)) {
      return currentLive;
    }
    if (isPreview) {
      return {
        reference: t('overlay.sampleRef', 'Івана 3:16'),
        text: t('overlay.sampleText', 'Бо так полюбив Бог світ, що дав Сина Свого Однородженого, щоб кожен, хто вірує в Нього, не загинув, але мав життя вічне.'),
        verses: [],
        translation: 'CUV',
        isBlack: false,
        isCleared: false
      };
    }
    return currentLive;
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
      var showTr = currentTheme.showDualTranslation !== false;
      var pTr = formatTranslationLabel(slide.translation);
      var sTr = formatTranslationLabel(slide.secondary.translation);
      var pEnd = (mode === 'inline-end' && showTr && pTr) ? (' <span class="dual-end-tr">' + escapeHtml(pTr) + '</span>') : '';
      var sEnd = (mode === 'inline-end' && showTr && sTr) ? (' <span class="dual-end-tr">' + escapeHtml(sTr) + '</span>') : '';
      return '<div class="dual-layout">' +
        '<div class="dual-col dual-col-primary"><div class="dual-primary-text">' + primaryHtml + pEnd + '</div></div>' +
        '<div class="dual-divider" aria-hidden="true"></div>' +
        '<div class="dual-col dual-col-secondary"><div class="dual-secondary-text">' + escapeHtml(slide.secondary.text) + sEnd + '</div></div>' +
        '</div>';
    }
    return primaryHtml;
  }

  function applyRefDisplay(slide) {
    if (!hasSlideContent(slide)) {
      overlayRefBar.style.display = '';
      overlayRefText.textContent = '';
      overlayTrText.textContent = '';
      return;
    }
    if (slide.secondary && slide.secondary.text) {
      var mode = getDualRefMode();
      var showTr = currentTheme.showDualTranslation !== false;
      var diff = hasDualNumberDiff(slide);
      var pTr = formatTranslationLabel(slide.translation);
      var sTr = formatTranslationLabel(slide.secondary.translation);
      overlayRefBar.style.display = '';
      overlayTrText.textContent = '';
      overlayTrText.style.display = 'none';
      if (mode === 'inline-end') {
        if (diff) {
          overlayRefText.innerHTML = escapeHtml(slide.reference || '') +
            '<span class="slide-ref-dot">•</span>' +
            escapeHtml(slide.secondary.reference || '');
        } else {
          overlayRefText.textContent = slide.reference || '';
        }
      } else if (showTr) {
        overlayRefText.innerHTML = escapeHtml(slide.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(pTr) + '</span>' +
          '<span class="slide-ref-dot">•</span>' +
          escapeHtml(slide.secondary.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(sTr) + '</span>';
      } else if (diff) {
        overlayRefText.innerHTML = escapeHtml(slide.reference || '') +
          '<span class="slide-ref-dot">•</span>' +
          escapeHtml(slide.secondary.reference || '');
      } else {
        overlayRefText.textContent = slide.reference || '';
      }
    } else {
      overlayRefBar.style.display = '';
      overlayRefText.textContent = slide.reference || '';
      overlayTrText.textContent = formatTranslationLabel(slide.translation);
      overlayTrText.style.display = currentTheme.showTranslation !== false ? 'inline' : 'none';
    }
  }

  function fitOverlayText() {
    if (!overlayVerseWrap || !overlayVerseText || !overlayBox) return;
    if (!overlayVerseText.textContent.trim()) return;

    var isDual = !!overlayVerseText.querySelector('.dual-secondary-text');
    var isDualCols = isDual && overlayBox.classList.contains('dual-layout-columns');
    var vh = window.innerHeight || 720;
    var minFont = 14;
    var maxFontBase = Number(currentTheme.maxFontSize) || 84;
    var refSizeBase = Number(currentTheme.refSize) || 50;
    var hasRefBar = !!(overlayRefBar && overlayRefBar.style.display !== 'none');

    function binaryFit(targetH, cap, maxW) {
      var low = minFont;
      var high = Math.max(minFont, cap);
      var best = minFont;
      while (low <= high) {
        var mid = Math.floor((low + high) / 2);
        overlayVerseText.style.fontSize = mid + 'px';
        if (overlayVerseText.scrollHeight <= targetH && overlayVerseText.scrollWidth <= maxW) {
          best = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      return best;
    }

    if (currentLayout === 'lower-third') {
      var ltRefPx = Math.max(13, Math.round((refSizeBase / 1080) * vh * 0.72));
      if (hasRefBar) {
        overlayRefText.style.fontSize = ltRefPx + 'px';
        overlayTrText.style.fontSize = Math.max(11, Math.round(ltRefPx * 0.84)) + 'px';
      }
      var ltMaxW = overlayVerseWrap.clientWidth + 1;
      if (ltMaxW <= 0) return;

      var refH = hasRefBar ? Math.max(24, overlayRefBar.offsetHeight) : 0;
      var maxBoxH = Math.round(vh * 0.24);
      var maxH = Math.max(36, maxBoxH - refH);
      var cap = Math.min(44, Math.max(minFont, Math.round((maxFontBase / 1080) * vh * 0.65)));
      if (isDual) cap = Math.max(minFont, Math.round(cap * 0.88));
      var size = binaryFit(maxH, cap, ltMaxW);
      overlayVerseText.style.fontSize = size + 'px';
      return;
    }

    var fsRefPx = Math.max(14, Math.round((refSizeBase / 1080) * vh));
    if (hasRefBar) {
      overlayRefText.style.fontSize = fsRefPx + 'px';
      overlayTrText.style.fontSize = Math.max(12, Math.round(fsRefPx * 0.84)) + 'px';
    }
    var fsMaxH = overlayVerseWrap.clientHeight;
    var fsMaxW = overlayVerseWrap.clientWidth + 1;
    if (fsMaxH <= 0 || fsMaxW <= 0) return;

    var fsCap = Math.max(minFont, Math.round((maxFontBase / 1080) * vh));
    if (isDualCols) fsCap = Math.max(minFont, Math.round(fsCap * 0.86));
    else if (isDual) fsCap = Math.max(minFont, Math.round(fsCap * 0.88));

    var finalSize = binaryFit(Math.floor(fsMaxH * 0.94), fsCap, fsMaxW);
    overlayVerseText.style.fontSize = finalSize + 'px';
  }

  function applyLayout(overlayCfg) {
    var layout = (overlayCfg && overlayCfg.layout === 'fullscreen') ? 'fullscreen' : 'lower-third';
    currentLayout = layout;
    overlayRoot.classList.toggle('layout-fullscreen', layout === 'fullscreen');
    overlayRoot.classList.toggle('layout-lower-third', layout !== 'fullscreen');
    fitOverlayText();
  }

  function applyTheme(theme) {
    if (theme && typeof theme === 'object') {
      var merged = Object.assign({}, currentTheme, theme);
      if (theme.maxFontSize == null && theme.fontScale != null) {
        merged.maxFontSize = Math.max(44, Math.min(120, Math.round(84 * Number(theme.fontScale))));
      }
      if (theme.refSize == null && theme.refScale != null) {
        merged.refSize = Math.max(24, Math.min(72, Math.round(50 * Number(theme.refScale))));
      }
      if (theme.refAlign == null && theme.refPosition != null) {
        merged.refAlign = (theme.refPosition === 'top' || theme.refPosition === 'bottom-center') ? 'center' : 'right';
      }
      if (theme.refVPos == null && theme.refPosition != null) {
        merged.refVPos = (theme.refPosition === 'top') ? 'top' : 'bottom';
      }
      merged.fontWeight = (String(merged.fontWeight || '600') === '400') ? '400' : '600';
      currentTheme = merged;
    }

    var safeTextColor = isDarkColor(currentTheme.textColor) ? '#f8fafc' : (currentTheme.textColor || '#f8fafc');
    var safeRefColor = isDarkColor(currentTheme.refColor) ? '#93c5fd' : (currentTheme.refColor || '#93c5fd');
    var safeAccent = isDarkColor(currentTheme.accentColor) ? '#60a5fa' : (currentTheme.accentColor || '#60a5fa');

    overlayVerseText.style.color = safeTextColor;
    overlayVerseText.style.fontWeight = String(currentTheme.fontWeight || '600');
    overlayVerseText.style.lineHeight = String(currentTheme.lineHeight || 1.32);
    overlayBox.style.setProperty('--overlay-ref-color', safeRefColor);
    overlayBox.style.setProperty('--overlay-accent', safeAccent);
    overlayBox.style.setProperty('--secondary-scale', '1');
    overlayBox.style.setProperty('--dual-end-tr-scale', String(Number(currentTheme.dualTrScale) || 0.7));
    overlayBox.style.setProperty('--ref-scale', String(Number(currentTheme.refScale) || 1));
    overlayBox.classList.toggle('dual-layout-columns', currentTheme.dualLayout === 'columns');
    overlayBox.classList.toggle('hide-dual-divider', currentTheme.showDualDivider === false);

    var ms = (currentTheme.transitionMs != null) ? Number(currentTheme.transitionMs) : 240;
    overlayBox.style.transitionDuration = ms + 'ms';
    overlayVerseText.style.transitionDuration = ms + 'ms';
    overlayRefBar.style.transitionDuration = ms + 'ms';

    var fontId = ['sans', 'verdana', 'calibri', 'serif'].indexOf(currentTheme.fontFamily) !== -1
      ? currentTheme.fontFamily
      : 'sans';
    overlayBox.classList.remove('font-sans', 'font-verdana', 'font-calibri', 'font-serif');
    overlayBox.classList.add('font-' + fontId);

    overlayBox.classList.remove('align-left', 'align-center', 'align-right');
    var tAlign = (currentTheme.textAlign === 'left' || currentTheme.textAlign === 'right') ? currentTheme.textAlign : 'center';
    overlayBox.classList.add('align-' + tAlign);

    overlayBox.classList.remove('ref-bottom-right', 'ref-bottom-center', 'ref-top', 'ref-v-top', 'ref-v-bottom', 'ref-h-left', 'ref-h-center', 'ref-h-right');
    overlayBox.classList.add('ref-v-' + (currentTheme.refVPos === 'top' ? 'top' : 'bottom'));
    var rAlign = (currentTheme.refAlign === 'left' || currentTheme.refAlign === 'center') ? currentTheme.refAlign : 'right';
    overlayBox.classList.add('ref-h-' + rAlign);

    var secStyle = ['dim', 'warm', 'italic', 'same'].indexOf(currentTheme.secondaryStyle) !== -1
      ? currentTheme.secondaryStyle
      : 'dim';
    overlayBox.classList.remove('sec-style-dim', 'sec-style-warm', 'sec-style-italic', 'sec-style-same');
    overlayBox.classList.add('sec-style-' + secStyle);

    var displaySlide = getDisplaySlide();
    if (hasSlideContent(displaySlide)) {
      overlayVerseText.innerHTML = buildVerseHtml(displaySlide);
      applyRefDisplay(displaySlide);
      fitOverlayText();
    }
  }

  function renderLive(live) {
    if (live && typeof live === 'object') {
      currentLive = Object.assign({}, currentLive, live);
    }

    var realHasContent = hasSlideContent(currentLive);
    var displaySlide = getDisplaySlide();
    var showSample = isPreview && !realHasContent;
    var isVisible = showSample || (realHasContent && !currentLive.isBlack && !currentLive.isCleared);

    overlayRoot.classList.toggle('is-hidden', !isVisible);

    var renderKey = JSON.stringify({
      sample: showSample,
      ref: displaySlide.reference,
      text: displaySlide.text,
      verses: displaySlide.verses,
      tr: displaySlide.translation,
      sec: displaySlide.secondary || null
    });

    if (renderKey === lastRenderedKey) {
      return;
    }
    lastRenderedKey = renderKey;
    clearFadeTimer();

    if (!hasSlideContent(displaySlide)) {
      overlayVerseText.classList.remove('fading');
      overlayRefBar.classList.remove('fading');
      overlayVerseText.innerHTML = '';
      overlayRefBar.style.display = '';
      overlayRefText.textContent = '';
      overlayTrText.textContent = '';
      return;
    }

    var ms = (currentTheme.transitionMs != null) ? Number(currentTheme.transitionMs) : 240;
    if (ms <= 0 || !overlayVerseText.textContent.trim()) {
      overlayVerseText.innerHTML = buildVerseHtml(displaySlide);
      applyRefDisplay(displaySlide);
      fitOverlayText();
      overlayVerseText.classList.remove('fading');
      overlayRefBar.classList.remove('fading');
      return;
    }

    overlayVerseText.classList.add('fading');
    overlayRefBar.classList.add('fading');
    fadeTimer = window.setTimeout(function () {
      fadeTimer = null;
      overlayVerseText.innerHTML = buildVerseHtml(displaySlide);
      applyRefDisplay(displaySlide);
      fitOverlayText();
      overlayVerseText.classList.remove('fading');
      overlayRefBar.classList.remove('fading');
    }, Math.max(40, Math.round(ms * 0.45)));
  }

  function applySnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (snap.overlay) applyLayout(snap.overlay);
    if (snap.theme) applyTheme(snap.theme);
    if (snap.live) renderLive(snap.live);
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

  if (isPreview) {
    document.body.classList.add('is-preview');
    if (previewBadge) previewBadge.classList.remove('hidden');
  }

  try {
    var I18n = window.BibleApp && window.BibleApp.I18n;
    if (I18n) {
      var savedRaw = localStorage.getItem('church-bible-operator-state');
      if (savedRaw) {
        var savedObj = JSON.parse(savedRaw);
        if (savedObj && savedObj.uiLang) I18n.setLang(savedObj.uiLang);
      }
      I18n.applyDom(document);
    }
  } catch (e) {}

  window.addEventListener('resize', function () {
    fitOverlayText();
  });

  applyLayout({ layout: currentLayout });
  applyTheme(currentTheme);
  renderLive(currentLive);
  fetchInitialSnapshot();
  connectStream();
})();
