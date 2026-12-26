(function (global) {
  'use strict';

  var BibleApp = global.BibleApp = global.BibleApp || {};

  var hooks = {
    getUiZoom: function () { return 1; },
    getKeyLabel: function (actionId) {
      var defaults = {
        searchRef: 'F',
        searchText: 'S',
        sendLive: 'Enter',
        prevVerse: '↑',
        nextVerse: '↓',
        toggleBlack: 'B',
        toggleClear: 'C'
      };
      return defaults[actionId] || '';
    },
    getArrowsLabel: function () { return '↑↓ / ←→'; },
    getActiveTab: function () { return 'history'; },
    setActiveTab: function () {},
    getAppearanceSubtab: function () { return 'bg'; },
    setAppearanceSubtab: function () {},
    onBeforeStart: function () {},
    onFinish: function () {}
  };

  var dom = {};
  var active = false;
  var currentIndex = 0;
  var savedTabId = null;
  var savedAppSubtab = null;
  var resizeRaf = 0;
  var resizeBound = false;
  var initialized = false;

  function t(key, params) {
    if (BibleApp.I18n && typeof BibleApp.I18n.t === 'function') {
      return BibleApp.I18n.t(key, params);
    }
    return key;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function kbd(label) {
    return '<kbd>' + escapeHtml(label) + '</kbd>';
  }

  function getSteps() {
    var searchRefKey = hooks.getKeyLabel('searchRef') || 'F';
    var searchTextKey = hooks.getKeyLabel('searchText') || 'S';
    var openBooksKey = hooks.getKeyLabel('openBooks') || 'G';
    var sendKey = hooks.getKeyLabel('sendLive') || 'Enter';
    var blackKey = hooks.getKeyLabel('toggleBlack') || 'B';
    var clearKey = hooks.getKeyLabel('toggleClear') || 'C';
    var arrowsLabel = hooks.getArrowsLabel() || '↑↓ / ←→';

    return [
      {
        id: 'ref-search',
        selector: '.search-ref-wrap',
        title: t('tour.s1Title'),
        bodyHtml: t('tour.s1Body', {
          searchRef: kbd(searchRefKey),
          enter: kbd('Enter'),
          dblEnter: kbd('2× Enter')
        }),
        placement: 'bottom'
      },
      {
        id: 'text-search',
        selector: '.search-text-wrap',
        title: t('tour.s2Title'),
        bodyHtml: t('tour.s2Body', {
          searchText: kbd(searchTextKey),
          enter: kbd('Enter'),
          dblEnter: kbd('2× Enter')
        }),
        placement: 'bottom'
      },
      {
        id: 'book-picker',
        selector: '.book-picker-group',
        title: t('tour.s3Title'),
        bodyHtml: t('tour.s3Body', {
          openBooks: kbd(openBooksKey),
          prevCh: kbd('‹'),
          nextCh: kbd('›')
        }),
        placement: 'bottom'
      },
      {
        id: 'verses-list',
        selector: '.verses-wrap',
        title: t('tour.s4Title'),
        bodyHtml: t('tour.s4Body', {
          dblClick: kbd('2×'),
          shiftClick: kbd(t('settings.sysRangeKbd')),
          copyKey: kbd('Ctrl+C')
        }),
        placement: 'right'
      },
      {
        id: 'monitors',
        selector: '.monitors-grid',
        title: t('tour.s5Title'),
        bodyHtml: t('tour.s5Body', { sendKey: kbd(sendKey), dblClick: kbd('2×') }),
        placement: 'bottom'
      },
      {
        id: 'air-main',
        selector: '.air-group-main',
        title: t('tour.s6Title'),
        bodyHtml: t('tour.s6Body', {
          sendKey: kbd(sendKey),
          arrows: kbd(arrowsLabel)
        }),
        placement: 'top'
      },
      {
        id: 'air-screen',
        selector: '.air-group-screen',
        title: t('tour.s7Title'),
        bodyHtml: t('tour.s7Body', {
          blackKey: kbd(blackKey),
          clearKey: kbd(clearKey)
        }),
        placement: 'top'
      },
      {
        id: 'module-picker',
        selector: '#modulePicker',
        title: t('tour.s8Title'),
        bodyHtml: t('tour.s8Body'),
        placement: 'bottom'
      },
      {
        id: 'history-tab',
        selector: '.tabs-panel',
        title: t('tour.s9Title'),
        bodyHtml: t('tour.s9Body', { rmb: kbd(BibleApp.I18n && BibleApp.I18n.getLang() === 'en' ? 'Right-click' : 'ПКМ') }),
        placement: 'top',
        tab: 'history'
      },
      {
        id: 'appearance-tab',
        selector: '.tabs-panel',
        title: t('tour.s10Title'),
        bodyHtml: t('tour.s10Body'),
        placement: 'top',
        tab: 'appearance',
        appSubtab: 'bg'
      },
      {
        id: 'screen-tab',
        selector: '.tabs-panel',
        title: t('tour.s11Title'),
        bodyHtml: t('tour.s11Body'),
        placement: 'top',
        tab: 'projector'
      },
      {
        id: 'settings-btn',
        selector: '#openSettingsBtn',
        title: t('tour.s12Title'),
        bodyHtml: t('tour.s12Body'),
        placement: 'bottom'
      }
    ];
  }

  function clamp(val, min, max) {
    if (max < min) return min;
    return Math.min(Math.max(val, min), max);
  }

  function computePopoverPosition(targetBox, popSize, viewport, preferredPlacement) {
    var gap = 14;
    var margin = 12;
    var vw = Math.max(200, viewport.width);
    var vh = Math.max(200, viewport.height);
    var pw = Math.min(popSize.width, vw - margin * 2);
    var ph = Math.min(popSize.height, vh - margin * 2);

    var order = [];
    if (preferredPlacement) order.push(preferredPlacement);
    ['bottom', 'top', 'right', 'left'].forEach(function (side) {
      if (order.indexOf(side) === -1) order.push(side);
    });

    var spaces = {
      bottom: vh - targetBox.bottom - gap - margin,
      top: targetBox.top - gap - margin,
      right: vw - targetBox.right - gap - margin,
      left: targetBox.left - gap - margin
    };

    var chosen = null;
    for (var i = 0; i < order.length; i++) {
      var side = order[i];
      if ((side === 'bottom' || side === 'top') && spaces[side] >= ph) {
        chosen = side;
        break;
      }
      if ((side === 'left' || side === 'right') && spaces[side] >= pw) {
        chosen = side;
        break;
      }
    }

    if (!chosen) {
      var bestScore = -Infinity;
      order.forEach(function (side) {
        var score = (side === 'left' || side === 'right')
          ? spaces[side] - pw
          : spaces[side] - ph;
        if (score > bestScore) {
          bestScore = score;
          chosen = side;
        }
      });
    }

    var left = margin;
    var top = margin;

    if (chosen === 'bottom') {
      left = targetBox.left + (targetBox.width - pw) / 2;
      top = targetBox.bottom + gap;
    } else if (chosen === 'top') {
      left = targetBox.left + (targetBox.width - pw) / 2;
      top = targetBox.top - ph - gap;
    } else if (chosen === 'right') {
      left = targetBox.right + gap;
      top = targetBox.top + (targetBox.height - ph) / 2;
    } else if (chosen === 'left') {
      left = targetBox.left - pw - gap;
      top = targetBox.top + (targetBox.height - ph) / 2;
    }

    left = clamp(left, margin, vw - pw - margin);
    top = clamp(top, margin, vh - ph - margin);

    return {
      left: Math.round(left),
      top: Math.round(top),
      placement: chosen
    };
  }

  function cacheDom() {
    dom.overlay = document.getElementById('tourOverlay');
    dom.spotlight = document.getElementById('tourSpotlight');
    dom.popover = document.getElementById('tourPopover');
    dom.stepBadge = document.getElementById('tourStepBadge');
    dom.closeBtn = document.getElementById('tourCloseBtn');
    dom.title = document.getElementById('tourTitle');
    dom.body = document.getElementById('tourBody');
    dom.dots = document.getElementById('tourDots');
    dom.skipBtn = document.getElementById('tourSkipBtn');
    dom.prevBtn = document.getElementById('tourPrevBtn');
    dom.nextBtn = document.getElementById('tourNextBtn');
  }

  function blurActiveElement() {
    var el = document.activeElement;
    if (el && typeof el.blur === 'function') {
      el.blur();
    }
  }

  function positionCurrentStep() {
    if (!active || !dom.overlay || !dom.spotlight || !dom.popover) return;
    var steps = getSteps();
    var step = steps[currentIndex];
    if (!step) return;

    var targetEl = document.querySelector(step.selector);
    var z = Math.max(0.5, Number(hooks.getUiZoom ? hooks.getUiZoom() : 1) || 1);
    var vw = window.innerWidth / z;
    var vh = window.innerHeight / z;
    var pad = step.padding != null ? step.padding : 6;

    var box;
    if (targetEl) {
      var rect = targetEl.getBoundingClientRect();
      box = {
        left: Math.max(4, (rect.left / z) - pad),
        top: Math.max(4, (rect.top / z) - pad),
        width: Math.min(vw - 8, (rect.width / z) + pad * 2),
        height: Math.min(vh - 8, (rect.height / z) + pad * 2)
      };
    } else {
      box = {
        left: Math.round(vw / 2 - 40),
        top: Math.round(vh / 2 - 40),
        width: 80,
        height: 80
      };
    }
    box.right = box.left + box.width;
    box.bottom = box.top + box.height;

    dom.spotlight.style.left = Math.round(box.left) + 'px';
    dom.spotlight.style.top = Math.round(box.top) + 'px';
    dom.spotlight.style.width = Math.round(box.width) + 'px';
    dom.spotlight.style.height = Math.round(box.height) + 'px';

    var popRect = dom.popover.getBoundingClientRect();
    var popW = (popRect.width ? popRect.width / z : dom.popover.offsetWidth) || 356;
    var popH = (popRect.height ? popRect.height / z : dom.popover.offsetHeight) || 210;

    var pos = computePopoverPosition(
      box,
      { width: popW, height: popH },
      { width: vw, height: vh },
      step.placement
    );

    dom.popover.style.left = pos.left + 'px';
    dom.popover.style.top = pos.top + 'px';
    dom.popover.setAttribute('data-placement', pos.placement || 'bottom');
  }

  function renderDots(total) {
    if (!dom.dots) return;
    var html = '';
    for (var i = 0; i < total; i++) {
      var isAct = i === currentIndex;
      html += '<button type="button" class="tour-dot' + (isAct ? ' active' : '') +
        '" data-tour-dot="' + i + '" role="tab" aria-selected="' + (isAct ? 'true' : 'false') +
        '" aria-label="' + escapeHtml(t('tour.dotAria', { n: i + 1 })) + '"></button>';
    }
    dom.dots.innerHTML = html;
    dom.dots.querySelectorAll('.tour-dot').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-tour-dot'), 10);
        if (!isNaN(idx)) goTo(idx);
      });
    });
  }

  function renderStep() {
    var steps = getSteps();
    var total = steps.length;
    var step = steps[currentIndex];
    if (!step) return;

    if (step.tab && hooks.setActiveTab) {
      hooks.setActiveTab(step.tab);
    }
    if (step.appSubtab && hooks.setAppearanceSubtab) {
      hooks.setAppearanceSubtab(step.appSubtab);
    }

    if (dom.stepBadge) {
      dom.stepBadge.textContent = t('tour.stepBadge', { cur: currentIndex + 1, total: total });
    }
    if (dom.title) {
      dom.title.textContent = step.title;
    }
    if (dom.body) {
      dom.body.innerHTML = step.bodyHtml;
    }

    renderDots(total);

    var isFirst = currentIndex === 0;
    var isLast = currentIndex === total - 1;

    if (dom.prevBtn) {
      dom.prevBtn.disabled = isFirst;
    }
    if (dom.nextBtn) {
      dom.nextBtn.textContent = isLast ? t('tour.done') : t('tour.next');
    }
    if (dom.skipBtn) {
      dom.skipBtn.classList.toggle('hidden', isLast);
    }

    positionCurrentStep();
    if (global.requestAnimationFrame) {
      global.requestAnimationFrame(positionCurrentStep);
    }
  }

  function onWindowResize() {
    if (resizeRaf) return;
    resizeRaf = global.requestAnimationFrame(function () {
      resizeRaf = 0;
      positionCurrentStep();
    });
  }

  function start(startIndex) {
    if (!dom.overlay) cacheDom();
    if (!dom.overlay) return;
    if (hooks.onBeforeStart) hooks.onBeforeStart();
    blurActiveElement();

    var steps = getSteps();
    savedTabId = hooks.getActiveTab ? hooks.getActiveTab() : null;
    savedAppSubtab = hooks.getAppearanceSubtab ? hooks.getAppearanceSubtab() : null;
    currentIndex = clamp(parseInt(startIndex, 10) || 0, 0, steps.length - 1);
    active = true;
    dom.overlay.classList.remove('hidden');

    if (!resizeBound) {
      global.addEventListener('resize', onWindowResize);
      resizeBound = true;
    }

    renderStep();
    if (dom.nextBtn && typeof dom.nextBtn.focus === 'function') {
      global.setTimeout(function () {
        if (active) dom.nextBtn.focus();
      }, 20);
    }
  }

  function goTo(index) {
    if (!active) return;
    var steps = getSteps();
    if (index < 0) index = 0;
    if (index >= steps.length) {
      stop(true);
      return;
    }
    currentIndex = index;
    renderStep();
  }

  function next() {
    if (!active) return;
    var steps = getSteps();
    if (currentIndex >= steps.length - 1) {
      stop(true);
      return;
    }
    currentIndex++;
    renderStep();
  }

  function prev() {
    if (!active || currentIndex <= 0) return;
    currentIndex--;
    renderStep();
  }

  function stop(completed) {
    if (!active) return;
    active = false;
    if (dom.overlay) {
      dom.overlay.classList.add('hidden');
    }
    if (resizeBound) {
      global.removeEventListener('resize', onWindowResize);
      resizeBound = false;
    }
    if (resizeRaf && global.cancelAnimationFrame) {
      global.cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    if (savedTabId && hooks.setActiveTab) {
      hooks.setActiveTab(savedTabId);
    }
    if (savedAppSubtab && hooks.setAppearanceSubtab) {
      hooks.setAppearanceSubtab(savedAppSubtab);
    }
    savedTabId = null;
    savedAppSubtab = null;
    if (hooks.onFinish) {
      hooks.onFinish(!!completed);
    }
  }

  function isActive() {
    return active;
  }

  function handleKeydown(evt) {
    if (!evt || !active) return false;

    if (evt.key === 'Escape') {
      evt.preventDefault();
      evt.stopPropagation();
      stop(false);
      return true;
    }
    if (evt.key === 'ArrowRight' || evt.key === 'Enter' || evt.code === 'NumpadEnter' || evt.code === 'Space') {
      evt.preventDefault();
      evt.stopPropagation();
      next();
      return true;
    }
    if (evt.key === 'ArrowLeft') {
      evt.preventDefault();
      evt.stopPropagation();
      prev();
      return true;
    }

    if (evt.key !== 'Tab') {
      evt.preventDefault();
      evt.stopPropagation();
    }
    return true;
  }

  function bindEvents() {
    if (dom.closeBtn) {
      dom.closeBtn.addEventListener('click', function () { stop(false); });
    }
    if (dom.skipBtn) {
      dom.skipBtn.addEventListener('click', function () { stop(false); });
    }
    if (dom.prevBtn) {
      dom.prevBtn.addEventListener('click', prev);
    }
    if (dom.nextBtn) {
      dom.nextBtn.addEventListener('click', next);
    }
  }

  function init(userHooks) {
    if (userHooks && typeof userHooks === 'object') {
      Object.keys(userHooks).forEach(function (k) {
        if (typeof userHooks[k] === 'function') {
          hooks[k] = userHooks[k];
        }
      });
    }
    cacheDom();
    if (!initialized) {
      bindEvents();
      initialized = true;
    }
  }

  BibleApp.Tour = {
    init: init,
    start: start,
    stop: stop,
    goTo: goTo,
    next: next,
    prev: prev,
    isActive: isActive,
    handleKeydown: handleKeydown,
    getSteps: getSteps,
    computePopoverPosition: computePopoverPosition
  };
})(window);
