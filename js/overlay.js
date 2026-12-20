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
    fontScale: 1.0,
    refScale: 1.0,
    fontWeight: '600',
    lineHeight: 1.32,
    transitionMs: 240,
    textAlign: 'center',
    refPosition: 'bottom-right',
    showTranslation: true,
    secondaryScale: 1,
    secondaryStyle: 'dim',
    dualRefMode: 'smart'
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

  function applyRefDisplay(slide) {
    if (!hasSlideContent(slide)) {
      overlayRefBar.style.display = '';
      overlayRefText.textContent = '';
      overlayTrText.textContent = '';
      return;
    }
    if (slide.secondary && slide.secondary.text) {
      var mode = getDualRefMode();
      var diff = hasDualNumberDiff(slide);
      var pTr = formatTranslationLabel(slide.translation);
      var sTr = formatTranslationLabel(slide.secondary.translation);
      if (mode === 'under-each' || (mode === 'smart' && diff)) {
        overlayRefBar.style.display = 'none';
        overlayRefText.textContent = '';
        overlayTrText.textContent = '';
        overlayTrText.style.display = 'none';
      } else if (mode === 'smart') {
        overlayRefBar.style.display = '';
        overlayRefText.textContent = slide.reference || '';
        overlayTrText.textContent = '';
        overlayTrText.style.display = 'none';
      } else {
        overlayRefBar.style.display = '';
        overlayRefText.innerHTML = escapeHtml(slide.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(pTr) + '</span>' +
          '<span class="slide-ref-dot">•</span>' +
          escapeHtml(slide.secondary.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(sTr) + '</span>';
        overlayTrText.textContent = '';
        overlayTrText.style.display = 'none';
      }
    } else {
      overlayRefBar.style.display = '';
      overlayRefText.textContent = slide.reference || '';
      overlayTrText.textContent = formatTranslationLabel(slide.translation);
      overlayTrText.style.display = currentTheme.showTranslation !== false ? 'inline' : 'none';
    }
  }

  function fitOverlayText(pass) {
    if (!overlayVerseWrap || !overlayVerseText || !overlayBox) return;
    if (!overlayVerseText.textContent.trim()) return;

    var vh = window.innerHeight || 720;
    var vw = window.innerWidth || 1280;
    var maxW = overlayVerseWrap.clientWidth + 1;
    if (maxW <= 0) return;

    var minFont = 14;
    var rScale = Number(currentTheme.refScale) || 1.0;

    function binaryFit(targetH, cap) {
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
      var refH = (overlayRefBar && overlayRefBar.style.display !== 'none') ? Math.max(24, overlayRefBar.offsetHeight) : 0;
      var maxBoxH = Math.round(vh * 0.24);
      var maxH = Math.max(36, maxBoxH - refH);
      var cap = Math.min(44, Math.max(minFont, Math.round(vh * 0.042)));
      var size = binaryFit(maxH, cap);
      overlayVerseText.style.fontSize = size + 'px';

      if (overlayRefBar && overlayRefBar.style.display !== 'none') {
        var ltRefPx = Math.max(13, Math.min(30, Math.round(size * 0.66 * rScale)));
        var ltTrPx = Math.max(11, Math.round(ltRefPx * 0.84));
        var prevLtRef = parseFloat(overlayRefText.style.fontSize) || 0;
        overlayRefText.style.fontSize = ltRefPx + 'px';
        overlayTrText.style.fontSize = ltTrPx + 'px';
        if (!pass && Math.abs(ltRefPx - prevLtRef) > 2) {
          fitOverlayText(1);
        }
      }
      return;
    }

    var fsMaxH = overlayVerseWrap.clientHeight;
    if (fsMaxH <= 0) return;

    var scale = Number(currentTheme.fontScale) || 1.0;
    var baseCap = Math.round(Math.min(fsMaxH * 0.15, maxW * 0.055));
    var fitAt100 = binaryFit(Math.floor(fsMaxH * 0.74), baseCap);

    var hardCap = Math.round(Math.min(fsMaxH * 0.42, maxW * 0.15));
    var hardMaxFit = binaryFit(Math.floor(fsMaxH * 0.98), hardCap);

    var desired = Math.round(fitAt100 * scale);
    var finalSize = Math.max(minFont, Math.min(hardMaxFit, desired));
    overlayVerseText.style.fontSize = finalSize + 'px';

    if (overlayRefBar && overlayRefBar.style.display !== 'none') {
      var maxRefPx = Math.round(vw * 0.044 * rScale);
      var refPx = Math.max(14, Math.min(maxRefPx, Math.round(finalSize * 0.68 * rScale)));
      var trPx = Math.max(12, Math.round(refPx * 0.84));
      var prevRefPx = parseFloat(overlayRefText.style.fontSize) || 0;
      overlayRefText.style.fontSize = refPx + 'px';
      overlayTrText.style.fontSize = trPx + 'px';
      if (!pass && Math.abs(refPx - prevRefPx) > 2) {
        fitOverlayText(1);
      }
    }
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
      currentTheme = Object.assign({}, currentTheme, theme);
    }

    var safeTextColor = isDarkColor(currentTheme.textColor) ? '#f8fafc' : (currentTheme.textColor || '#f8fafc');
    var safeRefColor = isDarkColor(currentTheme.refColor) ? '#93c5fd' : (currentTheme.refColor || '#93c5fd');
    var safeAccent = isDarkColor(currentTheme.accentColor) ? '#60a5fa' : (currentTheme.accentColor || '#60a5fa');

    overlayVerseText.style.color = safeTextColor;
    overlayVerseText.style.fontWeight = String(currentTheme.fontWeight || '600');
    overlayVerseText.style.lineHeight = String(currentTheme.lineHeight || 1.32);
    overlayBox.style.setProperty('--overlay-ref-color', safeRefColor);
    overlayBox.style.setProperty('--overlay-accent', safeAccent);
    overlayBox.style.setProperty('--secondary-scale', String(Number(currentTheme.secondaryScale) || 1));
    overlayBox.style.setProperty('--ref-scale', String(Number(currentTheme.refScale) || 1));

    var ms = (currentTheme.transitionMs != null) ? Number(currentTheme.transitionMs) : 240;
    overlayBox.style.transitionDuration = ms + 'ms';
    overlayVerseText.style.transitionDuration = ms + 'ms';
    overlayRefBar.style.transitionDuration = ms + 'ms';

    var fontId = ['sans', 'verdana', 'calibri', 'serif'].indexOf(currentTheme.fontFamily) !== -1
      ? currentTheme.fontFamily
      : 'sans';
    overlayBox.classList.remove('font-sans', 'font-verdana', 'font-calibri', 'font-serif');
    overlayBox.classList.add('font-' + fontId);

    overlayBox.classList.toggle('align-left', currentTheme.textAlign === 'left');
    overlayBox.classList.toggle('align-center', currentTheme.textAlign !== 'left');

    overlayBox.classList.remove('ref-bottom-right', 'ref-bottom-center', 'ref-top');
    overlayBox.classList.add('ref-' + (currentTheme.refPosition || 'bottom-right'));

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
