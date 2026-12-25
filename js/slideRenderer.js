(function (global) {
  'use strict';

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

  function parseHexLuma(hex) {
    var m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return null;
    var r = parseInt(m[1].substr(0, 2), 16) / 255;
    var g = parseInt(m[1].substr(2, 2), 16) / 255;
    var b = parseInt(m[1].substr(4, 2), 16) / 255;
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function isLightColor(hex) {
    var luma = parseHexLuma(hex);
    return luma !== null && luma > 0.65;
  }

  function isDarkColor(hex) {
    var luma = parseHexLuma(hex);
    return luma !== null && luma < 0.45;
  }

  function getDualRefMode(theme) {
    var m = theme && theme.dualRefMode;
    return (m === 'inline-end' || m === 'smart') ? 'inline-end' : 'bottom-combined';
  }

  function getSlideVerseNumbers(slide) {
    if (!slide) return [];
    var seen = Object.create(null);
    var nums = [];
    if (Array.isArray(slide.verses) && slide.verses.length > 0) {
      for (var i = 0; i < slide.verses.length; i++) {
        var v = slide.verses[i];
        var n = Number(v && v.verse);
        if (!isNaN(n) && n > 0 && !seen[n]) {
          seen[n] = true;
          nums.push(n);
        }
      }
    } else if (slide.verseStart) {
      var a = Number(slide.verseStart);
      var b = Number(slide.verseEnd != null ? slide.verseEnd : slide.verseStart);
      if (!isNaN(a) && !isNaN(b) && a > 0 && b >= a) {
        for (var k = a; k <= b; k++) {
          if (!seen[k]) {
            seen[k] = true;
            nums.push(k);
          }
        }
      }
    }
    nums.sort(function (x, y) { return x - y; });
    return nums;
  }

  function getVerseSequenceKey(verses) {
    if (!Array.isArray(verses) || verses.length === 0) return '';
    return verses.map(function (v) {
      if (v && v.chapterLabel) return String(v.chapterLabel);
      return (v && v.chapter != null ? (v.chapter + ':') : '') + String(v && v.verse != null ? v.verse : '');
    }).join(',');
  }

  function hasDualNumberDiff(slide) {
    if (!slide || !slide.secondary) return false;
    var sec = slide.secondary;
    if (sec.hasChapterSpan) return true;
    var chDiff = sec.chapter != null && slide.chapter != null && Number(sec.chapter) !== Number(slide.chapter);
    var vDiff = sec.verse != null && slide.verseStart != null && Number(sec.verse) !== Number(slide.verseStart);
    var pEnd = slide.verseEnd != null ? Number(slide.verseEnd) : Number(slide.verseStart);
    var sEnd = sec.verseEnd != null ? Number(sec.verseEnd) : Number(sec.verse);
    var endDiff = !isNaN(pEnd) && !isNaN(sEnd) && sEnd !== pEnd;
    if (chDiff || vDiff || endDiff) return true;
    if (Array.isArray(slide.verses) && slide.verses.length > 0 &&
        Array.isArray(sec.verses) && sec.verses.length > 0) {
      var pNums = slide.verses.map(function (v) { return String(v && v.verse); }).join(',');
      var sNums = sec.verses.map(function (v) { return String(v && v.verse); }).join(',');
      if (pNums !== sNums) return true;
    }
    return false;
  }

  function buildVersesArrayHtml(verses, fallbackText) {
    if (Array.isArray(verses) && verses.length > 1) {
      var parts = [];
      for (var i = 0; i < verses.length; i++) {
        var v = verses[i];
        if (!v) continue;
        if (i > 0) {
          var prev = verses[i - 1];
          var prevCh = prev && prev.chapter != null ? Number(prev.chapter) : null;
          var curCh = v.chapter != null ? Number(v.chapter) : null;
          var sameCh = (prevCh === null || curCh === null || prevCh === curCh);
          var prevNum = Number(prev && prev.verse);
          var curNum = Number(v.verse);
          if (sameCh && !isNaN(prevNum) && !isNaN(curNum) && curNum > prevNum + 1) {
            parts.push('<span class="verse-gap-ellipsis">...</span>');
          }
        }
        var label = v.chapterLabel ? String(v.chapterLabel) : String(v.verse != null ? v.verse : '');
        parts.push('<span class="verse-num-sup">' + escapeHtml(label) + '</span>' + escapeHtml(v.text || ''));
      }
      return parts.join(' ');
    }
    if (Array.isArray(verses) && verses.length === 1) {
      return escapeHtml((verses[0] && verses[0].text) || '');
    }
    return escapeHtml(fallbackText || '');
  }

  function buildVerseHtml(slide, theme, opts) {
    if (!slide) return '';
    var primaryHtml = buildVersesArrayHtml(slide.verses, slide.text);
    var sec = slide.secondary;
    var hasSec = !!(sec && (sec.text || (Array.isArray(sec.verses) && sec.verses.length > 0)));
    if (hasSec) {
      var secondaryHtml = buildVersesArrayHtml(sec.verses, sec.text);
      var noInlineTr = !!(opts && opts.noInlineTr);
      var mode = getDualRefMode(theme);
      var showTr = !theme || theme.showDualTranslation !== false;
      var pTr = formatTranslationLabel(slide.translation);
      var sTr = formatTranslationLabel(sec.translation);
      var pEnd = (!noInlineTr && mode === 'inline-end' && showTr && pTr)
        ? (' <span class="dual-end-tr">' + escapeHtml(pTr) + '</span>')
        : '';
      var sEnd = (!noInlineTr && mode === 'inline-end' && showTr && sTr)
        ? (' <span class="dual-end-tr">' + escapeHtml(sTr) + '</span>')
        : '';
      return '<div class="dual-layout">' +
        '<div class="dual-col dual-col-primary"><div class="dual-primary-text">' + primaryHtml + pEnd + '</div></div>' +
        '<div class="dual-divider" aria-hidden="true"></div>' +
        '<div class="dual-col dual-col-secondary"><div class="dual-secondary-text">' + secondaryHtml + sEnd + '</div></div>' +
        '</div>';
    }
    return primaryHtml;
  }

  function hasSlideContent(slide) {
    return !!(slide && (slide.reference || slide.text || (Array.isArray(slide.verses) && slide.verses.length > 0)));
  }

  function applyRefDisplay(slide, theme, refBarEl, refEl, trEl) {
    if (!refEl || !trEl) return;
    if (!hasSlideContent(slide)) {
      if (refBarEl) refBarEl.style.display = '';
      refEl.textContent = '';
      trEl.textContent = '';
      return;
    }

    var sec = slide.secondary;
    var isDual = !!(sec && (sec.text || (Array.isArray(sec.verses) && sec.verses.length > 0)));
    if (!isDual) {
      if (refBarEl) refBarEl.style.display = '';
      refEl.textContent = slide.reference || '';
      trEl.textContent = formatTranslationLabel(slide.translation);
      trEl.style.display = (!theme || theme.showTranslation !== false) ? 'inline' : 'none';
      return;
    }

    var mode = getDualRefMode(theme);
    var showTr = !theme || theme.showDualTranslation !== false;
    var diff = hasDualNumberDiff(slide);
    var pTr = formatTranslationLabel(slide.translation);
    var sTr = formatTranslationLabel(sec.translation);

    if (refBarEl) refBarEl.style.display = '';
    trEl.textContent = '';
    trEl.style.display = 'none';
    if (mode === 'inline-end') {
      if (diff) {
        refEl.innerHTML = escapeHtml(slide.reference || '') +
          '<span class="slide-ref-dot">•</span>' +
          escapeHtml(sec.reference || '');
      } else {
        refEl.textContent = slide.reference || '';
      }
    } else if (showTr) {
      refEl.innerHTML = escapeHtml(slide.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(pTr) + '</span>' +
        '<span class="slide-ref-dot">•</span>' +
        escapeHtml(sec.reference || '') + ' <span class="slide-ref-tr">' + escapeHtml(sTr) + '</span>';
    } else if (diff) {
      refEl.innerHTML = escapeHtml(slide.reference || '') +
        '<span class="slide-ref-dot">•</span>' +
        escapeHtml(sec.reference || '');
    } else {
      refEl.textContent = slide.reference || '';
    }
  }

  var BUILTIN_FONTS = ['sans', 'verdana', 'calibri', 'serif', 'inter', 'montserrat', 'roboto-slab', 'literata'];

  function applyFontFamily(targetEl, fontFamily) {
    if (!targetEl) return;
    for (var i = 0; i < BUILTIN_FONTS.length; i++) {
      targetEl.classList.remove('font-' + BUILTIN_FONTS[i]);
    }
    var val = String(fontFamily || 'sans');
    if (val.indexOf('sys:') === 0) {
      var fam = val.slice(4).trim();
      if (fam) {
        var safeFam = fam.replace(/["'\\]/g, '');
        targetEl.style.fontFamily = '"' + safeFam + '", "Segoe UI", system-ui, sans-serif';
        return;
      }
    }
    targetEl.style.fontFamily = '';
    var fontId = BUILTIN_FONTS.indexOf(val) !== -1 ? val : 'sans';
    targetEl.classList.add('font-' + fontId);
  }

  function binaryFitText(textEl, targetH, maxW, minFont, cap) {
    if (!textEl) return minFont || 14;
    var low = minFont || 14;
    var high = Math.max(low, cap || low);
    var best = low;
    while (low <= high) {
      var mid = Math.floor((low + high) / 2);
      textEl.style.fontSize = mid + 'px';
      if (textEl.scrollHeight <= targetH && textEl.scrollWidth <= maxW) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    textEl.style.fontSize = best + 'px';
    return best;
  }

  var api = {
    escapeHtml: escapeHtml,
    formatTranslationLabel: formatTranslationLabel,
    isLightColor: isLightColor,
    isDarkColor: isDarkColor,
    getDualRefMode: getDualRefMode,
    getSlideVerseNumbers: getSlideVerseNumbers,
    getVerseSequenceKey: getVerseSequenceKey,
    hasDualNumberDiff: hasDualNumberDiff,
    hasSlideContent: hasSlideContent,
    buildVersesArrayHtml: buildVersesArrayHtml,
    buildVerseHtml: buildVerseHtml,
    applyRefDisplay: applyRefDisplay,
    applyFontFamily: applyFontFamily,
    binaryFitText: binaryFitText,
    BUILTIN_FONTS: BUILTIN_FONTS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.SlideRenderer = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
