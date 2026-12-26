(function () {
  'use strict';

  var BOOKS_META = window.BibleApp.BOOKS_META;
  var BOOK_GROUPS = window.BibleApp.BOOK_GROUPS;
  var getBookById = window.BibleApp.getBookById;
  var getCanonicalBookNames = window.BibleApp.getCanonicalBookNames;
  var Parser = window.BibleApp.ReferenceParser;
  var Vers = window.BibleApp.Versification;
  var Store = window.BibleApp.BibleStore;
  var Sync = window.BibleApp.SyncChannel;
  var I18n = window.BibleApp.I18n;
  var Tour = window.BibleApp.Tour;
  var Renderer = window.BibleApp.SlideRenderer;

  function t(key, params) {
    return (I18n && typeof I18n.t === 'function') ? I18n.t(key, params) : key;
  }

  function isDemoMode() {
    return !!(window.__BIBLE_DEMO__ || (Store && typeof Store.isDemoMode === 'function' && Store.isDemoMode()));
  }

  function isMacOs() {
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  }

  function getDemoAssetPath(relPath) {
    var base = (window.__BIBLE_DEMO__ && window.__BIBLE_DEMO__.basePath)
      ? String(window.__BIBLE_DEMO__.basePath)
      : '';
    return base + relPath;
  }

  // App state
  var state = {
    modules: [],
    activeModuleId: 'ubio-full',
    secondaryModuleId: null,
    lastSecondaryModuleId: null,
    layout: 'standard',
    splitPct: null,
    bookPickerView: 'tiles',
    uiTheme: 'dark-graphite',
    uiLang: 'uk',
    verseFontSize: 14,
    showVerseFontButtons: true,
    uiZoom: 1.1,
    arrowMode: 'both',
    hotkeys: Object.assign({}, Store.DEFAULT_HOTKEYS),
    projectorScreenMode: 'auto',
    projectorAutoOpen: false,
    overlayLayout: 'lower-third',
    overlayLanEnabled: false,
    overlayLanIp: '',
    overlayServerStatus: null,
    stageConnected: false,
    stageScreenMode: 'auto',
    stageShowNext: true,
    stageShowClock: true,
    moduleOverrides: {},
    activeBookId: 'JHN',
    activeChapter: 3,
    rangeAnchorVerse: null,
    preview: null,
    previewFromHistory: false,
    live: {
      bookId: '',
      bookName: '',
      chapter: 0,
      verseStart: 0,
      verseEnd: 0,
      reference: '',
      text: '',
      verses: [],
      translation: '',
      isBlack: false,
      isCleared: false
    },
    pinned: [],
    history: [],
    theme: Object.assign({}, Store.DEFAULT_THEME),
    bgFileName: '',
    projectorConnected: false
  };

  var projectorWindow = null;
  var overlayWindow = null;

  var refItems = [];
  var refActiveIndex = 0;
  var refDebounceTimer = null;
  var refSearchJustFocused = false;

  var textItems = [];
  var textActiveIndex = 0;
  var textDebounceTimer = null;
  var textSearchJustFocused = false;

  var MAX_PINNED = 10;
  var MAX_SELECTED_VERSES = 10;
  var MAX_DUAL_SELECTED_VERSES = 5;
  var suppressHistoryClickUntil = 0;
  var moduleDropdownOpen = false;
  var dualDropdownMode = false;
  var bookPickerOpen = false;
  var pickerAwaitMouseMove = false;
  var pickerOpenPoint = null;
  var settingsOpen = false;
  var nativeWindowControlsBound = false;
  var recordingHotkeyAction = null;
  var renderedVersesKey = '';
  var flyoutBookId = null;
  var pinnedBookId = null;
  var flyoutHideTimer = null;
  var aimSwitchTimer = null;
  var mouseHistory = [];
  var BOOK_PICKER_VIEW_KEY = 'biblePlus.bookPickerView';
  var bookPickerView = 'tiles';
  var bookPickerFilter = '';
  var tilesSelectedBookId = null;

  // DOM references
  var el = {
    windowTitlebar: document.getElementById('windowTitlebar'),
    topbar: document.getElementById('topbar') || document.querySelector('.topbar'),
    metaThemeColor: document.getElementById('metaThemeColor'),
    browserFullscreenBtn: document.getElementById('browserFullscreenBtn'),
    winMinBtn: document.getElementById('winMinBtn'),
    winMaxBtn: document.getElementById('winMaxBtn'),
    winCloseBtn: document.getElementById('winCloseBtn'),
    windowResizeHandles: document.getElementById('windowResizeHandles'),
    workspace: document.querySelector('.workspace'),
    workspaceSplitter: document.getElementById('workspaceSplitter'),
    refSearchInput: document.getElementById('refSearchInput'),
    refSearchClearBtn: document.getElementById('refSearchClearBtn'),
    refSearchDropdown: document.getElementById('refSearchDropdown'),
    textSearchInput: document.getElementById('textSearchInput'),
    textSearchClearBtn: document.getElementById('textSearchClearBtn'),
    textSearchDropdown: document.getElementById('textSearchDropdown'),
    modulePicker: document.getElementById('modulePicker'),
    modulePickerBtn: document.getElementById('modulePickerBtn'),
    modulePickerLabel: document.getElementById('modulePickerLabel'),
    moduleDropdown: document.getElementById('moduleDropdown'),
    importModuleBtn: document.getElementById('importModuleBtn'),
    openBiblesFolderBtn: document.getElementById('openBiblesFolderBtn'),
    rescanModulesBtn: document.getElementById('rescanModulesBtn'),
    addTranslationsModal: document.getElementById('addTranslationsModal'),
    closeAddTrModalBtn: document.getElementById('closeAddTrModalBtn'),
    addTrDropzone: document.getElementById('addTrDropzone'),
    addTrFileInput: document.getElementById('addTrFileInput'),
    addTrPreviewCard: document.getElementById('addTrPreviewCard'),
    addTrFormatBadge: document.getElementById('addTrFormatBadge'),
    addTrStatsText: document.getElementById('addTrStatsText'),
    addTrBatchCounter: document.getElementById('addTrBatchCounter'),
    addTrSkipWarn: document.getElementById('addTrSkipWarn'),
    addTrSampleRef: document.getElementById('addTrSampleRef'),
    addTrSampleText: document.getElementById('addTrSampleText'),
    addTrNameInput: document.getElementById('addTrNameInput'),
    addTrShortInput: document.getElementById('addTrShortInput'),
    addTrLangSelect: document.getElementById('addTrLangSelect'),
    addTrStripMarkupCheck: document.getElementById('addTrStripMarkupCheck'),
    addTrCanonicalCheck: document.getElementById('addTrCanonicalCheck'),
    addTrCancelBtn: document.getElementById('addTrCancelBtn'),
    addTrCommitBtn: document.getElementById('addTrCommitBtn'),
    addTrImportAllBtn: document.getElementById('addTrImportAllBtn'),
    addTrOpenFolderBtn: document.getElementById('addTrOpenFolderBtn'),
    catalogLangFilter: document.getElementById('catalogLangFilter'),
    catalogSearchInput: document.getElementById('catalogSearchInput'),
    catalogInstalledOnly: document.getElementById('catalogInstalledOnly'),
    catalogInstalledLabel: document.getElementById('catalogInstalledLabel'),
    catalogRefreshBtn: document.getElementById('catalogRefreshBtn'),
    catalogList: document.getElementById('catalogList'),
    confirmModal: document.getElementById('confirmModal'),
    confirmModalTitle: document.getElementById('confirmModalTitle'),
    confirmModalMessage: document.getElementById('confirmModalMessage'),
    closeConfirmModalBtn: document.getElementById('closeConfirmModalBtn'),
    confirmModalCancelBtn: document.getElementById('confirmModalCancelBtn'),
    confirmModalOkBtn: document.getElementById('confirmModalOkBtn'),
    editModModal: document.getElementById('editModModal'),
    closeEditModBtn: document.getElementById('closeEditModBtn'),
    editModNameInput: document.getElementById('editModNameInput'),
    editModShortInput: document.getElementById('editModShortInput'),
    editModLangSelect: document.getElementById('editModLangSelect'),
    cancelEditModBtn: document.getElementById('cancelEditModBtn'),
    saveEditModBtn: document.getElementById('saveEditModBtn'),
    infoModModal: document.getElementById('infoModModal'),
    closeInfoModBtn: document.getElementById('closeInfoModBtn'),
    infoModGrid: document.getElementById('infoModGrid'),
    infoModOpenFolderBtn: document.getElementById('infoModOpenFolderBtn'),
    okInfoModBtn: document.getElementById('okInfoModBtn'),
    openHelpBtn: document.getElementById('openHelpBtn'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    startTourBtn: document.getElementById('startTourBtn'),
    settingsOverlay: document.getElementById('settingsOverlay'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    verseFontSizeSlider: document.getElementById('verseFontSizeSlider'),
    verseFontSizeLabel: document.getElementById('verseFontSizeLabel'),
    showVerseFontButtonsToggle: document.getElementById('showVerseFontButtonsToggle'),
    verseFontQuickGroup: document.getElementById('verseFontQuickGroup'),
    verseFontIncBtn: document.getElementById('verseFontIncBtn'),
    verseFontDecBtn: document.getElementById('verseFontDecBtn'),
    modulesManageList: document.getElementById('modulesManageList'),
    projectorTabStatus: document.getElementById('projectorTabStatus'),
    tabOpenProjectorBtn: document.getElementById('tabOpenProjectorBtn'),
    closeProjectorBtn: document.getElementById('closeProjectorBtn'),
    projectorScreenRow: document.getElementById('projectorScreenRow'),
    projectorScreenSelect: document.getElementById('projectorScreenSelect'),
    refreshScreensBtn: document.getElementById('refreshScreensBtn'),
    projectorAutoOpenRow: document.getElementById('projectorAutoOpenRow'),
    projectorAutoOpenToggle: document.getElementById('projectorAutoOpenToggle'),
    overlayUrlInput: document.getElementById('overlayUrlInput'),
    copyOverlayUrlBtn: document.getElementById('copyOverlayUrlBtn'),
    testOverlayBtn: document.getElementById('testOverlayBtn'),
    overlayLanToggle: document.getElementById('overlayLanToggle'),
    overlayLanIpSelect: document.getElementById('overlayLanIpSelect'),
    stageTabStatus: document.getElementById('stageTabStatus'),
    openStageBtn: document.getElementById('openStageBtn'),
    closeStageBtn: document.getElementById('closeStageBtn'),
    stageScreenRow: document.getElementById('stageScreenRow'),
    stageScreenSelect: document.getElementById('stageScreenSelect'),
    stageUrlInput: document.getElementById('stageUrlInput'),
    copyStageUrlBtn: document.getElementById('copyStageUrlBtn'),
    stageShowNextToggle: document.getElementById('stageShowNextToggle'),
    stageShowClockToggle: document.getElementById('stageShowClockToggle'),
    hotkeysConfigList: document.getElementById('hotkeysConfigList'),
    arrowModeRow: document.getElementById('arrowModeRow'),
    resetHotkeysBtn: document.getElementById('resetHotkeysBtn'),
    kbdSendLive: document.getElementById('kbdSendLive'),
    kbdToggleBlack: document.getElementById('kbdToggleBlack'),
    kbdToggleClear: document.getElementById('kbdToggleClear'),
    kbdSearchRef: document.getElementById('kbdSearchRef'),
    kbdSearchText: document.getElementById('kbdSearchText'),
    helpSearchRefKbd: document.getElementById('helpSearchRefKbd'),
    exportConfigBtn: document.getElementById('exportConfigBtn'),
    importConfigBtn: document.getElementById('importConfigBtn'),
    importConfigInput: document.getElementById('importConfigInput'),
    prevChapterBtn: document.getElementById('prevChapterBtn'),
    nextChapterBtn: document.getElementById('nextChapterBtn'),
    openBookPickerBtn: document.getElementById('openBookPickerBtn'),
    bookPickerBtnLabel: document.getElementById('bookPickerBtnLabel'),
    kbdOpenBooks: document.getElementById('kbdOpenBooks'),
    versesMetaBadge: document.getElementById('versesMetaBadge'),
    bookPickerOverlay: document.getElementById('bookPickerOverlay'),
    bookPickerModal: document.getElementById('bookPickerModal'),
    closeBookPickerBtn: document.getElementById('closeBookPickerBtn'),
    bookPickerViewSwitch: document.getElementById('bookPickerViewSwitch'),
    bookPickerFilterPill: document.getElementById('bookPickerFilterPill'),
    bookPickerFilterText: document.getElementById('bookPickerFilterText'),
    bookPickerFilterClear: document.getElementById('bookPickerFilterClear'),
    bookPickerFilterHint: document.getElementById('bookPickerFilterHint'),
    bookPickerInlineChapters: document.getElementById('bookPickerInlineChapters'),
    otBooksGrid: document.getElementById('otBooksGrid'),
    ntBooksGrid: document.getElementById('ntBooksGrid'),
    dcBooksSection: document.getElementById('dcBooksSection'),
    dcBooksGrid: document.getElementById('dcBooksGrid'),
    chaptersFlyout: document.getElementById('chaptersFlyout'),
    contextMenu: document.getElementById('contextMenu'),
    versesList: document.getElementById('versesList'),
    previewRefLabel: document.getElementById('previewRefLabel'),
    liveRefLabel: document.getElementById('liveRefLabel'),
    liveBadge: document.getElementById('liveBadge'),
    liveStateTag: document.getElementById('liveStateTag'),
    sendLiveBtn: document.getElementById('sendLiveBtn'),
    prevVerseBtn: document.getElementById('prevVerseBtn'),
    nextVerseBtn: document.getElementById('nextVerseBtn'),
    toggleBlackBtn: document.getElementById('toggleBlackBtn'),
    toggleClearBtn: document.getElementById('toggleClearBtn'),
    historyCount: document.getElementById('historyCount'),
    historyToolbar: document.getElementById('historyToolbar'),
    historyList: document.getElementById('historyList'),
    unpinAllBtn: document.getElementById('unpinAllBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    themePresetsRow: document.getElementById('themePresetsRow'),
    uploadBgBtn: document.getElementById('uploadBgBtn'),
    removeBgBtn: document.getElementById('removeBgBtn'),
    bgFileName: document.getElementById('bgFileName'),
    uploadBgInput: document.getElementById('uploadBgInput'),
    dimSlider: document.getElementById('dimSlider'),
    dimValueLabel: document.getElementById('dimValueLabel'),
    maxFontSizeSlider: document.getElementById('maxFontSizeSlider'),
    maxFontSizeLabel: document.getElementById('maxFontSizeLabel'),
    refSizeSlider: document.getElementById('refSizeSlider'),
    refSizeLabel: document.getElementById('refSizeLabel'),
    textColorInput: document.getElementById('textColorInput'),
    refColorInput: document.getElementById('refColorInput'),
    fontFamilySelect: document.getElementById('fontFamilySelect'),
    systemFontsOptgroup: document.getElementById('systemFontsOptgroup'),
    showTranslationToggle: document.getElementById('showTranslationToggle'),
    dualTrScaleGroup: document.getElementById('dualTrScaleGroup'),
    dualTrScaleSlider: document.getElementById('dualTrScaleSlider'),
    dualTrScaleLabel: document.getElementById('dualTrScaleLabel'),
    showDualDividerToggle: document.getElementById('showDualDividerToggle'),
    quickOptsWrap: document.getElementById('quickOptsWrap'),
    quickOptsBtn: document.getElementById('quickOptsBtn'),
    quickOptsPopover: document.getElementById('quickOptsPopover'),
    quickClearToBlackToggle: document.getElementById('quickClearToBlackToggle'),
    quickShowTranslationToggle: document.getElementById('quickShowTranslationToggle'),
    quickFontDecBtn: document.getElementById('quickFontDecBtn'),
    quickFontIncBtn: document.getElementById('quickFontIncBtn'),
    quickFontSizeLabel: document.getElementById('quickFontSizeLabel'),
    previewLightbox: document.getElementById('previewLightbox'),
    previewLightboxClose: document.getElementById('previewLightboxClose'),
    lightboxStage: document.getElementById('lightboxStage'),
    lightboxBgImage: document.getElementById('lightboxBgImage'),
    lightboxBgVideo: document.getElementById('lightboxBgVideo'),
    lightboxDimLayer: document.getElementById('lightboxDimLayer'),
    lightboxContent: document.getElementById('lightboxContent'),
    lightboxVerseWrap: document.getElementById('lightboxVerseWrap'),
    lightboxVerseText: document.getElementById('lightboxVerseText'),
    lightboxRefBar: document.getElementById('lightboxRefBar'),
    lightboxReference: document.getElementById('lightboxReference'),
    lightboxTranslation: document.getElementById('lightboxTranslation'),
    toastContainer: document.getElementById('toastContainer'),

    previewStage: document.getElementById('previewStage'),
    previewBgImage: document.getElementById('previewBgImage'),
    previewBgVideo: document.getElementById('previewBgVideo'),
    previewDimLayer: document.getElementById('previewDimLayer'),
    previewContent: document.getElementById('previewContent'),
    previewVerseWrap: document.getElementById('previewVerseWrap'),
    previewVerseText: document.getElementById('previewVerseText'),
    previewRefBar: document.getElementById('previewRefBar'),
    previewReference: document.getElementById('previewReference'),
    previewTranslation: document.getElementById('previewTranslation'),
    previewEmptyOverlay: document.getElementById('previewEmptyOverlay'),
    previewNote: document.getElementById('previewNote'),

    liveStage: document.getElementById('liveStage'),
    liveBgImage: document.getElementById('liveBgImage'),
    liveBgVideo: document.getElementById('liveBgVideo'),
    liveDimLayer: document.getElementById('liveDimLayer'),
    liveContent: document.getElementById('liveContent'),
    liveVerseWrap: document.getElementById('liveVerseWrap'),
    liveVerseText: document.getElementById('liveVerseText'),
    liveRefBar: document.getElementById('liveRefBar'),
    liveReference: document.getElementById('liveReference'),
    liveTranslation: document.getElementById('liveTranslation'),
    liveBlackout: document.getElementById('liveBlackout')
  };

  function showToast(msg, type) {
    if (!el.toastContainer) return;
    while (el.toastContainer.children.length >= 2) {
      el.toastContainer.firstElementChild.remove();
    }
    var div = document.createElement('div');
    div.className = 'toast' + (type ? ' ' + type : '');
    div.textContent = msg;
    el.toastContainer.appendChild(div);
    var duration = (type === 'warn') ? 4000 : ((type === 'error') ? 3200 : 2000);
    window.setTimeout(function () {
      div.style.opacity = '0';
      div.style.transform = 'translateY(-6px)';
      window.setTimeout(function () {
        if (div.parentNode) div.remove();
      }, 240);
    }, duration);
  }

  function escapeHtml(str) {
    return Renderer.escapeHtml(str);
  }

  function formatTranslationLabel(tr) {
    return Renderer.formatTranslationLabel(tr);
  }

  function getPinSvgHtml(filled) {
    if (filled) {
      return '<svg class="pin-svg" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">' +
        '<path d="M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a6 6 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707s.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a6 6 0 0 1 1.013.16l3.134-3.133a3 3 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146"/>' +
        '</svg>';
    }
    return '<svg class="pin-svg" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">' +
      '<path d="M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a6 6 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707s.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a6 6 0 0 1 1.013.16l3.134-3.133a3 3 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146m.122 2.112v-.002zm0-.002v.002a.5.5 0 0 1-.122.51L6.293 6.878a.5.5 0 0 1-.511.12H5.78l-.014-.004a5 5 0 0 0-.288-.076 5 5 0 0 0-.765-.116c-.422-.028-.836.008-1.175.15l5.51 5.509c.141-.34.177-.753.149-1.175a5 5 0 0 0-.192-1.054l-.004-.013v-.001a.5.5 0 0 1 .12-.512l3.536-3.535a.5.5 0 0 1 .532-.115l.096.022c.087.017.208.034.344.034q.172.002.343-.04L9.927 2.028q-.042.172-.04.343a1.8 1.8 0 0 0 .062.46z"/>' +
      '</svg>';
  }

  function getUiIconSvg(name) {
    if (name === 'play') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">' +
        '<path d="M4.2 3.1a.7.7 0 0 1 1.06-.6l7.5 4.9a.7.7 0 0 1 0 1.2l-7.5 4.9a.7.7 0 0 1-1.06-.6z"/>' +
        '</svg>';
    }
    if (name === 'copy') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="5.5" y="5.5" width="8" height="8.5" rx="1.4"/>' +
        '<path d="M10.5 5.5V3.4A1.4 1.4 0 0 0 9.1 2H3.9A1.4 1.4 0 0 0 2.5 3.4v6.2A1.4 1.4 0 0 0 3.9 11h1.6"/>' +
        '</svg>';
    }
    if (name === 'x') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
        '<path d="M4 4l8 8M12 4l-8 8"/>' +
        '</svg>';
    }
    if (name === 'chevron-right') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M6 3.5L10.5 8 6 12.5"/>' +
        '</svg>';
    }
    if (name === 'check') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3.5 8.5l3 3 6-6.5"/>' +
        '</svg>';
    }
    if (name === 'arrow-up') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M8 12.5V3.5M4 7.5L8 3.5l4 4"/>' +
        '</svg>';
    }
    if (name === 'arrow-down') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M8 3.5v9M4 8.5L8 12.5l4-4"/>' +
        '</svg>';
    }
    if (name === 'arrow-left') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12.5 8H3.5M7.5 4L3.5 8l4 4"/>' +
        '</svg>';
    }
    if (name === 'arrow-right') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3.5 8h9M8.5 4l4 4-4 4"/>' +
        '</svg>';
    }
    if (name === 'swap') {
      return '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M5.5 13V3M3 5.5L5.5 3 8 5.5M10.5 3v10M8 10.5L10.5 13 13 10.5"/>' +
        '</svg>';
    }
    return '';
  }

  function formatVersesForCopy(verses) {
    if (!Array.isArray(verses) || verses.length === 0) return '';
    var out = '';
    for (var i = 0; i < verses.length; i++) {
      var v = verses[i];
      var curNum = Number(v.verse);
      var curText = String(v.text || '').trim();
      var line = (!isNaN(curNum) && curNum > 0) ? (curNum + ' ' + curText) : curText;
      if (i === 0) {
        out = line;
      } else {
        var prevNum = Number(verses[i - 1].verse);
        var hasGap = !isNaN(prevNum) && !isNaN(curNum) && (curNum > prevNum + 1);
        out += (hasGap ? '\n\n' : '\n') + line;
      }
    }
    return out;
  }

  function copyPlainText(textToCopy, successMsg) {
    var msg = successMsg || t('toast.copied');
    if (!textToCopy || !String(textToCopy).trim()) return;

    function fallbackCopy() {
      var prevFocus = document.activeElement;
      var ta = document.createElement('textarea');
      ta.value = textToCopy;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
      try {
        if (document.execCommand('copy')) {
          showToast(msg, 'success');
        }
      } catch (e) {}
      ta.remove();
      if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) {
        try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
      }
    }

    function webCopy() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy).then(function () {
          showToast(msg, 'success');
        }).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    }

    var api = getNativeApi();
    if (api && typeof api.copy_to_clipboard === 'function') {
      api.copy_to_clipboard(textToCopy).then(function (res) {
        if (res && res.ok) {
          showToast(msg, 'success');
        } else {
          webCopy();
        }
      }).catch(webCopy);
    } else {
      webCopy();
    }
  }

  function copySlideText(slide) {
    if (!slide) return;
    var enriched = enrichSlideWithSecondary(slide);
    var primaryBody = (Array.isArray(enriched.verses) && enriched.verses.length > 0)
      ? formatVersesForCopy(enriched.verses)
      : String(enriched.text || '').trim();
    var textToCopy = primaryBody + (enriched.reference ? '\n\n' + enriched.reference : '');
    if (enriched.secondary && enriched.secondary.text) {
      var secBody = (Array.isArray(enriched.secondary.verses) && enriched.secondary.verses.length > 0)
        ? formatVersesForCopy(enriched.secondary.verses)
        : ((enriched.secondary.verse != null ? (enriched.secondary.verse + ' ') : '') + String(enriched.secondary.text || '').trim());
      textToCopy = primaryBody +
        '\n' + enriched.reference + ' ' + formatTranslationLabel(enriched.translation) +
        '\n\n' + secBody +
        '\n' + enriched.secondary.reference + ' ' + formatTranslationLabel(enriched.secondary.translation);
    }
    copyPlainText(textToCopy, t('toast.copied'));
  }

  function highlightText(rawText, query, fuzzyMode) {
    var safeText = escapeHtml(rawText || '');
    var norm = Parser.normalizeText(query || '');
    if (!norm || norm.length < 2) return safeText;
    var tokens = norm.split(' ')
      .filter(function (t) { return t.length >= 2; })
      .sort(function (a, b) { return b.length - a.length; });
    if (tokens.length === 0) return safeText;
    var stemSet = Object.create(null);
    var tokenStems = [];
    if (typeof Parser.stemWord === 'function') {
      tokens.forEach(function (t) {
        var st = t.length >= 3 ? Parser.stemWord(t) : '';
        tokenStems.push(st);
        if (st && st.length >= 3) stemSet[st] = true;
      });
    }
    return safeText.replace(/[a-zA-Zа-яА-ЯіІїЇєЄґҐ'’]+/g, function (word) {
      var wNorm = Parser.normalizeText(word);
      if (!wNorm || wNorm.length < 2) return word;
      for (var i = 0; i < tokens.length; i++) {
        var tok = tokens[i];
        if (tok.length <= 3 ? wNorm.indexOf(tok) === 0 : wNorm.indexOf(tok) !== -1) {
          return '<mark class="search-hl">' + word + '</mark>';
        }
      }
      var wStem = typeof Parser.stemWord === 'function' ? Parser.stemWord(wNorm) : '';
      if (wStem && stemSet[wStem]) {
        return '<mark class="search-hl">' + word + '</mark>';
      }
      if (fuzzyMode && typeof Parser.isFuzzyWordMatch === 'function') {
        for (var j = 0; j < tokens.length; j++) {
          if (tokens[j].length >= 4 &&
              (Parser.isFuzzyWordMatch(tokens[j], wNorm) ||
               (tokenStems[j] && wStem && Parser.isFuzzyWordMatch(tokenStems[j], wStem)))) {
            return '<mark class="search-hl">' + word + '</mark>';
          }
        }
      }
      return word;
    });
  }

  function getActiveModule() {
    for (var i = 0; i < state.modules.length; i++) {
      if (state.modules[i].id === state.activeModuleId) return state.modules[i];
    }
    return state.modules[0] || null;
  }

  function getModuleShortName(mod) {
    if (!mod) return '';
    var ov = state.moduleOverrides && state.moduleOverrides[mod.id];
    if (ov && typeof ov.shortName === 'string' && ov.shortName.trim()) {
      return ov.shortName.trim();
    }
    return mod.shortName || mod.name || '';
  }

  function isModuleHidden(modId) {
    return !!(state.moduleOverrides && state.moduleOverrides[modId] && state.moduleOverrides[modId].hidden);
  }

  function persistState() {
    Store.saveOperatorState({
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
      hotkeys: state.hotkeys || Store.DEFAULT_HOTKEYS,
      projectorScreenMode: state.projectorScreenMode || 'auto',
      projectorAutoOpen: !!state.projectorAutoOpen,
      overlayLayout: state.overlayLayout === 'fullscreen' ? 'fullscreen' : 'lower-third',
      overlayLanEnabled: !!state.overlayLanEnabled,
      overlayLanIp: state.overlayLanIp || '',
      stageScreenMode: state.stageScreenMode || 'auto',
      stageShowNext: state.stageShowNext !== false,
      stageShowClock: state.stageShowClock !== false,
      moduleOverrides: state.moduleOverrides || {},
      pinned: state.pinned,
      history: state.history,
      theme: state.theme
    });
  }

  function isLiveVisible() {
    return !!(state.live && state.live.reference && !state.live.isBlack && !state.live.isCleared);
  }

  // SYNC CHANNEL
  var sync = Sync.create('operator', function (payload) {
    if (!payload || !payload.type) return;
    if (payload.type === 'PROJECTOR_READY' || payload.type === 'PONG') {
      setProjectorConnected(true);
      sync.send({ type: 'FULL_SYNC', state: state.live, theme: state.theme, hotkeys: state.hotkeys, arrowMode: state.arrowMode, uiLang: state.uiLang });
    } else if (payload.type === 'PROJECTOR_CLOSED') {
      projectorWindow = null;
      sync.removeTargetWindow('projector');
      setProjectorConnected(false);
    } else if (payload.type === 'STAGE_READY') {
      setStageConnected(true);
      sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
    } else if (payload.type === 'STAGE_CLOSED') {
      stageWindow = null;
      sync.removeTargetWindow('stage');
      setStageConnected(false);
    } else if (payload.type === 'OVERLAY_READY') {
      sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
    } else if (payload.type === 'OVERLAY_CLOSED') {
      overlayWindow = null;
      sync.removeTargetWindow('overlay');
    } else if (payload.type === 'REMOTE_KEY') {
      if (payload.action === 'NEXT') stepLive(1);
      else if (payload.action === 'PREV') stepLive(-1);
      else if (payload.action === 'TOGGLE_BLACK') toggleBlack();
      else if (payload.action === 'TOGGLE_CLEAR') toggleClear();
    }
  });

  var hasTriedAutoOpenProjector = false;
  var stageWindow = null;

  function buildLivePayloadForBroadcast() {
    var payload = Object.assign({}, state.live);
    var nextVerse = null;
    try {
      var mod = getActiveModule();
      if (mod && state.live && state.live.bookId && state.live.reference) {
        var next = Parser.stepVerse(mod, state.live, 1);
        if (next && next.text) {
          var nextMeta = getBookById(next.bookId);
          var cleanNextBook = getCleanBookDisplayName(nextMeta, next.bookName, mod && mod.language);
          nextVerse = {
            reference: Parser.formatReference(cleanNextBook, next.chapter, next.verseStart, next.verseEnd),
            text: String(next.text || '')
          };
        }
      }
    } catch (e) {}
    payload.nextVerse = nextVerse;
    return payload;
  }

  function getActiveLanIp() {
    var st = state.overlayServerStatus;
    if (!st || !st.lanEnabled) return '';
    var ips = Array.isArray(st.lanIps) && st.lanIps.length > 0
      ? st.lanIps
      : (st.lanIp ? [st.lanIp] : []);
    if (ips.length === 0) return '';
    if (state.overlayLanIp && ips.indexOf(state.overlayLanIp) !== -1) {
      return state.overlayLanIp;
    }
    return ips[0];
  }

  function getStageUrl() {
    var st = state.overlayServerStatus;
    if (state.overlayLanEnabled && st && st.lanEnabled) {
      var ip = getActiveLanIp();
      if (ip && st.lanPort) return 'http://' + ip + ':' + st.lanPort + '/stage.html';
      if (st.stageLanUrl) return st.stageLanUrl;
    }
    if (st && st.stageLocalUrl) return st.stageLocalUrl;
    if (isDemoMode() || !window.location.origin || window.location.origin === 'null' || window.location.protocol === 'file:') {
      return 'http://127.0.0.1:17820/stage.html';
    }
    return window.location.origin + '/stage.html';
  }

  function setStageConnected(connected) {
    state.stageConnected = !!connected;
    if (el.stageTabStatus) {
      el.stageTabStatus.textContent = connected ? t('proj.statusOn') : t('proj.statusOff');
      el.stageTabStatus.classList.toggle('is-connected', !!connected);
    }
    if (el.overlayLanIpSelect) {
    el.overlayLanIpSelect.addEventListener('change', function () {
      state.overlayLanIp = el.overlayLanIpSelect.value || '';
      persistState();
      renderOverlayControls();
    });
  }

  if (el.openStageBtn) {
      el.openStageBtn.classList.toggle('hidden', !!connected);
    }
    if (el.closeStageBtn) {
      el.closeStageBtn.classList.toggle('hidden', !connected);
    }
  }

  function sanitizeThemeForOverlay(theme) {
    if (!theme || typeof theme !== 'object') return {};
    var copy = Object.assign({}, theme);
    delete copy.bgImageDataUrl;
    return copy;
  }

  function buildFullBroadcastSnapshot() {
    return {
      live: buildLivePayloadForBroadcast(),
      theme: sanitizeThemeForOverlay(state.theme),
      overlay: { layout: state.overlayLayout || 'lower-third' },
      stage: { showNext: state.stageShowNext !== false, showClock: state.stageShowClock !== false }
    };
  }

  function pushOverlayStateToServer(partial) {
    if (isDemoMode()) {
      sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: partial || {}, uiLang: state.uiLang });
      return;
    }
    try {
      fetch('/api/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partial || {})
      }).catch(function () {});
    } catch (e) {}
  }

  function getOverlayUrl() {
    var st = state.overlayServerStatus;
    if (state.overlayLanEnabled && st && st.lanEnabled) {
      var ip = getActiveLanIp();
      if (ip && st.lanPort) return 'http://' + ip + ':' + st.lanPort + '/overlay.html';
      if (st.lanUrl) return st.lanUrl;
    }
    if (st && st.localUrl) return st.localUrl;
    if (isDemoMode() || !window.location.origin || window.location.origin === 'null' || window.location.protocol === 'file:') {
      return 'http://127.0.0.1:17820/overlay.html';
    }
    return window.location.origin + '/overlay.html';
  }

  function renderOverlayControls() {
    document.querySelectorAll('[data-overlay-layout]').forEach(function (btn) {
      var isActive = btn.getAttribute('data-overlay-layout') === (state.overlayLayout || 'lower-third');
      btn.classList.toggle('active', isActive);
    });
    if (el.overlayLanToggle) {
      el.overlayLanToggle.checked = !!state.overlayLanEnabled;
    }
    if (el.overlayLanIpSelect) {
      var st = state.overlayServerStatus;
      var ips = (st && st.lanEnabled && Array.isArray(st.lanIps)) ? st.lanIps : [];
      if (state.overlayLanEnabled && ips.length > 1) {
        var curIp = getActiveLanIp();
        el.overlayLanIpSelect.innerHTML = ips.map(function (ip) {
          return '<option value="' + escapeHtml(ip) + '"' + (ip === curIp ? ' selected' : '') + '>' + escapeHtml(ip) + '</option>';
        }).join('');
        el.overlayLanIpSelect.classList.remove('hidden');
      } else {
        el.overlayLanIpSelect.classList.add('hidden');
      }
    }
    if (el.overlayUrlInput) {
      el.overlayUrlInput.value = getOverlayUrl();
    }
    if (el.projectorAutoOpenToggle) {
      el.projectorAutoOpenToggle.checked = !!state.projectorAutoOpen;
    }
    if (el.stageUrlInput) {
      el.stageUrlInput.value = getStageUrl();
    }
    if (el.stageShowNextToggle) {
      el.stageShowNextToggle.checked = state.stageShowNext !== false;
    }
    if (el.stageShowClockToggle) {
      el.stageShowClockToggle.checked = state.stageShowClock !== false;
    }
  }

  function syncOverlayServerStatus(applyDesired) {
    if (isDemoMode()) {
      state.overlayLanEnabled = false;
      renderOverlayControls();
      return;
    }
    var req;
    if (applyDesired && state.overlayLanEnabled) {
      req = fetch('/api/overlay-server', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true })
      });
    } else {
      req = fetch('/api/overlay-server', { cache: 'no-store' });
    }
    req.then(function (r) { return r.ok ? r.json() : null; })
      .then(function (res) {
        if (!res) return;
        state.overlayServerStatus = res;
        if (applyDesired && state.overlayLanEnabled && !res.lanEnabled) {
          state.overlayLanEnabled = false;
          showToast(t('screen.lanError'), 'error');
        } else if (res.error) {
          showToast(t('screen.lanError'), 'error');
        }
        renderOverlayControls();
      })
      .catch(function () {
        renderOverlayControls();
      });
  }

  function setProjectorConnected(connected) {
    state.projectorConnected = connected;
    if (el.projectorTabStatus) {
      el.projectorTabStatus.textContent = connected ? t('proj.statusOn') : t('proj.statusOff');
      el.projectorTabStatus.classList.toggle('is-connected', connected);
    }
    if (el.tabOpenProjectorBtn) {
      el.tabOpenProjectorBtn.classList.toggle('hidden', connected);
    }
    if (el.closeProjectorBtn) {
      el.closeProjectorBtn.classList.toggle('hidden', !connected);
    }
  }

  function pushLiveToProjector() {
    sync.send({ type: 'LIVE_STATE', state: state.live });
    pushOverlayStateToServer({ live: buildLivePayloadForBroadcast() });
  }

  function pushThemeToProjector() {
    sync.send({ type: 'THEME_STATE', theme: state.theme });
    pushOverlayStateToServer({ theme: sanitizeThemeForOverlay(state.theme) });
  }

  function pushHotkeysToProjector() {
    sync.send({ type: 'HOTKEYS_STATE', hotkeys: state.hotkeys, arrowMode: state.arrowMode });
  }

  function getNativeApi() {
    return (window.pywebview && window.pywebview.api) ? window.pywebview.api : null;
  }

  function refreshNativeScreens() {
    var api = getNativeApi();
    if (!api) return;
    initNativeWindowControls();
    applyUiTheme();
    if (typeof api.get_screens !== 'function' || !el.projectorScreenSelect) return;
    api.get_screens().then(function (screens) {
      if (el.projectorScreenRow) el.projectorScreenRow.classList.remove('hidden');
      if (el.projectorAutoOpenRow) el.projectorAutoOpenRow.classList.remove('hidden');
      if (el.projectorAutoOpenToggle) el.projectorAutoOpenToggle.checked = !!state.projectorAutoOpen;
      var opts = [{ value: 'auto', label: t('proj.screenAuto') }];
      if (Array.isArray(screens)) {
        screens.forEach(function (s, idx) {
          var dims = (s.width && s.height) ? (' (' + s.width + '×' + s.height + ')') : '';
          opts.push({
            value: 'screen:' + (s.index != null ? s.index : idx),
            label: t('proj.screenItem', { n: idx + 1 }) + dims
          });
        });
      }
      opts.push({ value: 'window', label: t('proj.screenWindow') });

      var curMode = state.projectorScreenMode || 'auto';
      if (!opts.some(function (o) { return o.value === curMode; })) {
        curMode = 'auto';
        state.projectorScreenMode = 'auto';
      }

      el.projectorScreenSelect.innerHTML = opts.map(function (o) {
        return '<option value="' + escapeHtml(o.value) + '"' + (o.value === curMode ? ' selected' : '') + '>' + escapeHtml(o.label) + '</option>';
      }).join('');

      if (el.stageScreenSelect) {
        if (el.stageScreenRow) el.stageScreenRow.classList.remove('hidden');
        var curStageMode = state.stageScreenMode || 'auto';
        if (!opts.some(function (o) { return o.value === curStageMode; })) {
          curStageMode = 'auto';
          state.stageScreenMode = 'auto';
        }
        el.stageScreenSelect.innerHTML = opts.map(function (o) {
          return '<option value="' + escapeHtml(o.value) + '"' + (o.value === curStageMode ? ' selected' : '') + '>' + escapeHtml(o.label) + '</option>';
        }).join('');
      }

      if (!hasTriedAutoOpenProjector) {
        hasTriedAutoOpenProjector = true;
        if (state.projectorAutoOpen && !state.projectorConnected && Array.isArray(screens) && screens.length >= 2) {
          openProjector();
        }
      }
    }).catch(function () {});
  }

  var UI_THEME_META_COLORS = {
    'dark-midnight': '#111827',
    'dark-graphite': '#18181b',
    'light-day': '#ffffff',
    'light-warm': '#fbf9f4'
  };

  function setNativeWindowMaximized(isMax) {
    var max = !!isMax;
    document.body.classList.toggle('is-window-maximized', max);
    if (el.winMaxBtn) {
      el.winMaxBtn.title = max ? t('win.restore') : t('win.maximize');
      el.winMaxBtn.setAttribute('aria-label', el.winMaxBtn.title);
      el.winMaxBtn.innerHTML = max
        ? '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="3.5" y="1.5" width="7" height="7" rx="0.5"/><path d="M1.5 3.5v7h7" stroke-linejoin="round"/></svg>'
        : '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" rx="0.5"/></svg>';
    }
  }

  function initNativeWindowControls() {
    var api = getNativeApi();
    if (!api || typeof api.get_window_state !== 'function') return;
    document.body.classList.add('is-desktop-app');
    api.get_window_state().then(function (st) {
      if (st && typeof st.maximized === 'boolean') {
        setNativeWindowMaximized(st.maximized);
      }
    }).catch(function () {});

    if (nativeWindowControlsBound) return;
    nativeWindowControlsBound = true;

    if (el.winMinBtn) {
      el.winMinBtn.addEventListener('click', function () {
        var cur = getNativeApi();
        if (cur && typeof cur.minimize_window === 'function') cur.minimize_window().catch(function () {});
      });
    }
    if (el.winMaxBtn) {
      el.winMaxBtn.addEventListener('click', function () {
        var cur = getNativeApi();
        if (cur && typeof cur.toggle_maximize_window === 'function') {
          cur.toggle_maximize_window().then(function (res) {
            if (res && typeof res.maximized === 'boolean') setNativeWindowMaximized(res.maximized);
          }).catch(function () {});
        }
      });
    }
    if (el.winCloseBtn) {
      el.winCloseBtn.addEventListener('click', function () {
        var cur = getNativeApi();
        if (cur && typeof cur.close_window === 'function') cur.close_window().catch(function () {});
      });
    }
    function bindDragRegion(containerEl) {
      if (!containerEl) return;
      containerEl.addEventListener('mousedown', function (evt) {
        if (evt.button !== 0) return;
        var target = evt.target;
        if (target && target.closest && target.closest('button, input, select, textarea, a, label, .omnibox, .omnibox-dropdown, .module-picker, .module-dropdown, .window-controls')) {
          return;
        }
        var cur = getNativeApi();
        if (!cur) return;
        if (evt.detail === 2) {
          evt.preventDefault();
          if (typeof cur.toggle_maximize_window === 'function') {
            cur.toggle_maximize_window().then(function (res) {
              if (res && typeof res.maximized === 'boolean') setNativeWindowMaximized(res.maximized);
            }).catch(function () {});
          }
        } else if (evt.detail === 1) {
          evt.preventDefault();
          if (typeof cur.start_window_drag === 'function') cur.start_window_drag().catch(function () {});
        }
      });
    }
    bindDragRegion(el.windowTitlebar);
    if (el.windowResizeHandles) {
      el.windowResizeHandles.addEventListener('mousedown', function (evt) {
        if (evt.button !== 0) return;
        var handle = evt.target && evt.target.closest ? evt.target.closest('[data-resize]') : null;
        if (!handle) return;
        var edge = handle.getAttribute('data-resize');
        var cur = getNativeApi();
        if (edge && cur && typeof cur.start_window_resize === 'function') {
          evt.preventDefault();
          cur.start_window_resize(edge).catch(function () {});
        }
      });
    }
  }

  function updateBrowserFullscreenBtn() {
    if (!el.browserFullscreenBtn) return;
    var isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    var mac = isMacOs();
    el.browserFullscreenBtn.title = isFs
      ? t(mac ? 'topbar.fullscreenExitTitleMac' : 'topbar.fullscreenExitTitle')
      : t(mac ? 'topbar.fullscreenTitleMac' : 'topbar.fullscreenTitle');
    el.browserFullscreenBtn.setAttribute('aria-label', isFs ? t('topbar.fullscreenExitAria') : t('topbar.fullscreenAria'));
    el.browserFullscreenBtn.innerHTML = isFs
      ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4"/></svg>'
      : '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"/></svg>';
  }

  if (el.browserFullscreenBtn) {
    el.browserFullscreenBtn.addEventListener('click', function () {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(function () {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } else if (document.documentElement) {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(function () {
            showToast(t('toast.fullscreenBlocked'), 'error');
          });
        } else if (document.documentElement.webkitRequestFullscreen) {
          document.documentElement.webkitRequestFullscreen();
        }
      }
    });
  }
  document.addEventListener('fullscreenchange', updateBrowserFullscreenBtn);
  document.addEventListener('webkitfullscreenchange', updateBrowserFullscreenBtn);

  window.BibleApp = window.BibleApp || {};
  window.BibleApp.onNativeWindowState = function (st) {
    if (st && typeof st.maximized === 'boolean') {
      setNativeWindowMaximized(st.maximized);
    }
  };
  window.BibleApp.onNativeProjectorClosed = function () {
    projectorWindow = null;
    setProjectorConnected(false);
  };
  window.BibleApp.onNativeStageClosed = function () {
    stageWindow = null;
    setStageConnected(false);
  };

  function openStage() {
    var api = getNativeApi();
    if (api && typeof api.open_stage === 'function') {
      api.open_stage(state.stageScreenMode || 'auto').then(function () {
        setStageConnected(true);
        pushOverlayStateToServer({
          live: buildLivePayloadForBroadcast(),
          stage: { showNext: state.stageShowNext !== false, showClock: state.stageShowClock !== false }
        });
      }).catch(function () {
        showToast(t('toast.projectorError'), 'error');
      });
      return;
    }

    if (stageWindow && !stageWindow.closed) {
      stageWindow.focus();
      sync.addTargetWindow('stage', stageWindow);
      setStageConnected(true);
      if (isDemoMode()) {
        sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
      }
      return;
    }
    stageWindow = window.open(
      getDemoAssetPath('stage.html'),
      'churchBibleStage',
      'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
    );
    if (!stageWindow) {
      showToast(t('toast.popupBlocked'), 'error');
      return;
    }
    sync.addTargetWindow('stage', stageWindow);
    setStageConnected(true);
    if (isDemoMode()) {
      window.setTimeout(function () {
        sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
      }, 350);
      window.setTimeout(function () {
        sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
      }, 900);
    } else {
      pushOverlayStateToServer({
        live: buildLivePayloadForBroadcast(),
        stage: { showNext: state.stageShowNext !== false, showClock: state.stageShowClock !== false }
      });
    }
  }

  function closeStage() {
    var api = getNativeApi();
    if (api && typeof api.close_stage === 'function') {
      api.close_stage().catch(function () {});
    } else {
      if (isDemoMode()) sync.send({ type: 'CLOSE_STAGE' });
      if (stageWindow && !stageWindow.closed) {
        try { stageWindow.close(); } catch (e) {}
      }
      stageWindow = null;
      sync.removeTargetWindow('stage');
    }
    setStageConnected(false);
  }

  function openProjector() {
    var api = getNativeApi();
    if (api && typeof api.open_projector === 'function') {
      api.open_projector(state.projectorScreenMode || 'auto').then(function () {
        window.setTimeout(function () {
          sync.send({ type: 'FULL_SYNC', state: state.live, theme: state.theme, hotkeys: state.hotkeys, arrowMode: state.arrowMode, uiLang: state.uiLang });
        }, 400);
      }).catch(function () {
        showToast(t('toast.projectorError'), 'error');
      });
      return;
    }

    if (projectorWindow && !projectorWindow.closed) {
      projectorWindow.focus();
      sync.setTargetWindow(projectorWindow);
      sync.send({ type: 'FULL_SYNC', state: state.live, theme: state.theme, hotkeys: state.hotkeys, arrowMode: state.arrowMode, uiLang: state.uiLang });
      return;
    }
    projectorWindow = window.open(
      getDemoAssetPath('projector.html'),
      'churchBibleProjector',
      'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
    );
    if (!projectorWindow) {
      showToast(t('toast.popupBlocked'), 'error');
      return;
    }
    sync.setTargetWindow(projectorWindow);
    window.setTimeout(function () {
      sync.send({ type: 'FULL_SYNC', state: state.live, theme: state.theme, hotkeys: state.hotkeys, arrowMode: state.arrowMode, uiLang: state.uiLang });
    }, 350);
    window.setTimeout(function () {
      sync.send({ type: 'FULL_SYNC', state: state.live, theme: state.theme, hotkeys: state.hotkeys, arrowMode: state.arrowMode, uiLang: state.uiLang });
    }, 900);
  }

  function closeProjector() {
    var api = getNativeApi();
    if (api && typeof api.close_projector === 'function') {
      api.close_projector().catch(function () {});
    } else if (projectorWindow && !projectorWindow.closed) {
      try { projectorWindow.close(); } catch (e) {}
      projectorWindow = null;
    }
    sync.send({ type: 'CLOSE_PROJECTOR' });
    sync.removeTargetWindow('projector');
    setProjectorConnected(false);
  }

  // MINI SCREEN RENDERING
  function getDualRefMode() {
    return Renderer.getDualRefMode(state.theme);
  }

  function getDualLayout() {
    return (state.theme && state.theme.dualLayout === 'columns') ? 'columns' : 'stack';
  }

  function buildVerseHtml(slide) {
    return Renderer.buildVerseHtml(slide, state.theme);
  }

  function fitMiniText(wrapEl, textEl, stageEl, refBarEl, refEl, trEl) {
    if (!wrapEl || !textEl || !textEl.textContent.trim()) return;

    var isDual = !!textEl.querySelector('.dual-secondary-text');
    var isDualCols = isDual && !!(textEl.closest && textEl.closest('.dual-layout-columns'));
    var isLightbox = !!(stageEl && stageEl.id === 'lightboxStage');
    var stageH = (stageEl && stageEl.clientHeight) || (isLightbox ? 720 : 180);
    var refSizeBase = Number(state.theme.refSize) || 50;
    var minRef = isLightbox ? 14 : 6;
    var refPx = Math.max(minRef, Math.round((refSizeBase / 1080) * stageH * 10) / 10);
    var hasRefBar = !!(refBarEl && refBarEl.style.display !== 'none' && refEl);

    if (hasRefBar) {
      refEl.style.fontSize = refPx + 'px';
      if (trEl) trEl.style.fontSize = Math.max(isLightbox ? 12 : 5.5, Math.round(refPx * 0.84 * 10) / 10) + 'px';
    }

    var maxH = wrapEl.clientHeight;
    var maxW = wrapEl.clientWidth + 1;
    if (maxH <= 0 || maxW <= 0) return;

    var minFont = isLightbox ? 14 : 6;
    var maxFontBase = Number(state.theme.maxFontSize) || 84;
    var cap = Math.max(minFont, Math.round((maxFontBase / 1080) * stageH));
    if (isDualCols) cap = Math.max(minFont, Math.round(cap * 0.86));
    else if (isDual) cap = Math.max(minFont, Math.round(cap * 0.88));

    Renderer.binaryFitText(textEl, Math.floor(maxH * 0.94), maxW, minFont, cap);
  }

  function isLightColor(hex) {
    return Renderer.isLightColor(hex);
  }

  function applyThemeToMiniStage(stageEl, bgEl, videoEl, dimEl, contentEl, verseEl, refEl, trEl) {
    var t = state.theme;
    var hasVideoBg = !!t.bgVideoUrl;
    var hasImageBg = !hasVideoBg && !!t.bgImageDataUrl;
    var isLightBg = !hasVideoBg && !hasImageBg && isLightColor(t.bgColor);
    stageEl.style.backgroundColor = t.bgColor || '#070b14';
    stageEl.style.backgroundImage = (hasVideoBg || hasImageBg) ? 'none' : (t.bgGradient || 'none');

    if (videoEl) {
      if (hasVideoBg) {
        var desiredSrc = String(t.bgVideoUrl);
        if (videoEl.getAttribute('data-src') !== desiredSrc) {
          videoEl.setAttribute('data-src', desiredSrc);
          videoEl.src = desiredSrc;
          videoEl.muted = true;
          videoEl.loop = true;
          videoEl.play().catch(function () {});
        }
        videoEl.classList.add('has-video');
      } else {
        if (videoEl.getAttribute('data-src')) {
          videoEl.pause();
          videoEl.removeAttribute('src');
          videoEl.removeAttribute('data-src');
          videoEl.load();
        }
        videoEl.classList.remove('has-video');
      }
    }

    if (hasImageBg) {
      bgEl.style.backgroundImage = 'url("' + t.bgImageDataUrl + '")';
      bgEl.classList.add('has-image');
      dimEl.style.background = 'rgba(0, 0, 0, ' + t.dimOpacity + ')';
    } else if (hasVideoBg) {
      bgEl.style.backgroundImage = 'none';
      bgEl.classList.remove('has-image');
      dimEl.style.background = 'rgba(0, 0, 0, ' + t.dimOpacity + ')';
    } else {
      bgEl.style.backgroundImage = 'none';
      bgEl.classList.remove('has-image');
      dimEl.style.background = isLightBg
        ? 'rgba(0, 0, 0, 0)'
        : 'rgba(0, 0, 0, ' + Math.max(0, t.dimOpacity * 0.35) + ')';
    }

    contentEl.classList.toggle('light-slide', isLightBg);

    verseEl.style.color = t.textColor || '#f8fafc';
    verseEl.style.fontWeight = String(t.fontWeight || '600');
    verseEl.style.lineHeight = String(t.lineHeight || 1.32);
    refEl.style.color = t.refColor || '#93c5fd';
    trEl.style.color = t.refColor || '#93c5fd';

    var pad = Number(t.paddingPct);
    if (!pad || pad < 1) pad = 7;
    contentEl.style.padding = Math.max(2, pad - 1) + '% ' + pad + '%';

    var stageH = stageEl.clientHeight || 180;
    var refSizeBase = Number(t.refSize) || 50;
    var refPx = Math.max(6, Math.round((refSizeBase / 1080) * stageH * 10) / 10);
    var trPx = Math.max(5.5, Math.round(refPx * 0.84 * 10) / 10);
    refEl.style.fontSize = refPx + 'px';
    trEl.style.fontSize = trPx + 'px';

    var transMs = (t.transitionMs != null) ? Number(t.transitionMs) : 420;
    verseEl.style.transitionDuration = transMs + 'ms';
    if (refEl.parentElement) refEl.parentElement.style.transitionDuration = transMs + 'ms';

    Renderer.applyFontFamily(contentEl, t.fontFamily);
    contentEl.classList.remove('align-left', 'align-center', 'align-right');
    var tAlign = (t.textAlign === 'left' || t.textAlign === 'right') ? t.textAlign : 'center';
    contentEl.classList.add('align-' + tAlign);
    contentEl.classList.remove('ref-bottom-right', 'ref-bottom-center', 'ref-top', 'ref-v-top', 'ref-v-bottom', 'ref-h-left', 'ref-h-center', 'ref-h-right');
    contentEl.classList.add('ref-v-' + (t.refVPos === 'top' ? 'top' : 'bottom'));
    var rAlign = (t.refAlign === 'left' || t.refAlign === 'center') ? t.refAlign : 'right';
    contentEl.classList.add('ref-h-' + rAlign);

    contentEl.style.setProperty('--secondary-scale', '1');
    contentEl.style.setProperty('--dual-end-tr-scale', String(Number(t.dualTrScale) || 0.7));
    contentEl.style.setProperty('--slide-ref-color', t.refColor || '#93c5fd');
    contentEl.classList.toggle('dual-layout-columns', getDualLayout() === 'columns');
    contentEl.classList.toggle('hide-dual-divider', t.showDualDivider === false);
    var secStyle = ['dim', 'warm', 'italic', 'same'].indexOf(t.secondaryStyle) !== -1
      ? t.secondaryStyle
      : 'dim';
    contentEl.classList.remove('sec-style-dim', 'sec-style-warm', 'sec-style-italic', 'sec-style-same');
    contentEl.classList.add('sec-style-' + secStyle);

    trEl.style.display = t.showTranslation ? 'inline' : 'none';
  }

  function applyDualRefToMonitor(slide, refBarEl, refEl, trEl) {
    Renderer.applyRefDisplay(slide, state.theme, refBarEl, refEl, trEl);
  }

  var lastLiveMonitorKey = '';
  var liveMonitorFadeTimer = null;

  function renderPreviewLightbox() {
    if (!el.previewLightbox || el.previewLightbox.classList.contains('hidden')) return;
    applyThemeToMiniStage(
      el.lightboxStage, el.lightboxBgImage, el.lightboxBgVideo, el.lightboxDimLayer, el.lightboxContent,
      el.lightboxVerseText, el.lightboxReference, el.lightboxTranslation
    );
    var hasPreview = !!(state.preview && state.preview.reference);
    el.lightboxContent.classList.toggle('is-empty', !hasPreview);
    if (hasPreview) {
      el.lightboxVerseText.innerHTML = buildVerseHtml(state.preview);
      applyDualRefToMonitor(state.preview, el.lightboxRefBar, el.lightboxReference, el.lightboxTranslation);
      fitMiniText(el.lightboxVerseWrap, el.lightboxVerseText, el.lightboxStage, el.lightboxRefBar, el.lightboxReference, el.lightboxTranslation);
    } else {
      el.lightboxVerseText.innerHTML = '';
      el.lightboxReference.textContent = '';
      el.lightboxTranslation.textContent = '';
    }
  }

  function openPreviewLightbox() {
    if (!el.previewLightbox || !(state.preview && state.preview.reference)) return;
    el.previewLightbox.classList.remove('hidden');
    window.requestAnimationFrame(renderPreviewLightbox);
  }

  function closePreviewLightbox() {
    if (!el.previewLightbox) return;
    el.previewLightbox.classList.add('hidden');
  }

  function renderMonitors() {
    applyThemeToMiniStage(
      el.previewStage, el.previewBgImage, el.previewBgVideo, el.previewDimLayer, el.previewContent,
      el.previewVerseText, el.previewReference, el.previewTranslation
    );
    applyThemeToMiniStage(
      el.liveStage, el.liveBgImage, el.liveBgVideo, el.liveDimLayer, el.liveContent,
      el.liveVerseText, el.liveReference, el.liveTranslation
    );

    // Preview
    var hasPreview = !!(state.preview && state.preview.reference);
    var previewDual = !!(hasPreview && state.preview.secondary && state.preview.secondary.text);
    el.previewEmptyOverlay.classList.toggle('hidden', hasPreview);
    el.previewContent.classList.toggle('is-empty', !hasPreview);
    el.previewRefLabel.textContent = !hasPreview
      ? '—'
      : (previewDual ? (state.preview.reference + ' • ' + state.preview.secondary.reference) : state.preview.reference);
    if (el.previewNote) {
      var noteKey = hasPreview ? state.preview.secondaryNote : null;
      if (noteKey === 'range') el.previewNote.textContent = t('monitor.noteRangeSingle');
      else if (noteKey === 'headerOnly') el.previewNote.textContent = t('monitor.noteHeaderOnly');
      else if (noteKey === 'missing') el.previewNote.textContent = t('monitor.noteMissingSec');
      else el.previewNote.textContent = '';
      el.previewNote.classList.toggle('hidden', !noteKey);
    }
    if (hasPreview) {
      el.previewVerseText.innerHTML = buildVerseHtml(state.preview);
      applyDualRefToMonitor(state.preview, el.previewRefBar, el.previewReference, el.previewTranslation);
      fitMiniText(el.previewVerseWrap, el.previewVerseText, el.previewStage, el.previewRefBar, el.previewReference, el.previewTranslation);
    } else {
      el.previewVerseText.innerHTML = '';
      el.previewReference.textContent = '';
      el.previewTranslation.textContent = '';
      if (el.previewRefBar) el.previewRefBar.style.display = '';
    }

    // Live
    var hasLive = !!(state.live && state.live.reference);
    var liveDual = !!(hasLive && state.live.secondary && state.live.secondary.text);
    var effectiveLiveBlack = !!state.live.isBlack || (!!state.theme.clearToBlack && (!!state.live.isCleared || !hasLive));
    el.liveContent.classList.toggle('is-empty', !hasLive);
    el.liveContent.classList.toggle('is-cleared', !!(state.live.isCleared || effectiveLiveBlack));
    el.liveBlackout.classList.toggle('active', effectiveLiveBlack);
    if (el.liveBgVideo && state.theme.bgVideoUrl) {
      if (effectiveLiveBlack) el.liveBgVideo.pause();
      else el.liveBgVideo.play().catch(function () {});
    }
    el.liveRefLabel.textContent = !hasLive
      ? '—'
      : (liveDual ? (state.live.reference + ' • ' + state.live.secondary.reference) : state.live.reference);
    el.liveBadge.classList.toggle('is-on-air', hasLive && !state.live.isBlack && !state.live.isCleared);

    if (hasLive) {
      var liveKey = JSON.stringify({
        ref: state.live.reference,
        text: state.live.text,
        verses: state.live.verses,
        tr: state.live.translation,
        sec: state.live.secondary || null
      });
      var ms = (state.theme.transitionMs != null) ? Number(state.theme.transitionMs) : 420;
      if (liveKey !== lastLiveMonitorKey) {
        var hadContent = !!lastLiveMonitorKey;
        lastLiveMonitorKey = liveKey;
        if (liveMonitorFadeTimer) {
          window.clearTimeout(liveMonitorFadeTimer);
          liveMonitorFadeTimer = null;
        }
        if (hadContent && ms > 0 && el.liveVerseText.textContent.trim()) {
          el.liveVerseText.classList.add('fading');
          if (el.liveRefBar) el.liveRefBar.classList.add('fading');
          liveMonitorFadeTimer = window.setTimeout(function () {
            liveMonitorFadeTimer = null;
            el.liveVerseText.innerHTML = buildVerseHtml(state.live);
            applyDualRefToMonitor(state.live, el.liveRefBar, el.liveReference, el.liveTranslation);
            fitMiniText(el.liveVerseWrap, el.liveVerseText, el.liveStage, el.liveRefBar, el.liveReference, el.liveTranslation);
            el.liveVerseText.classList.remove('fading');
            if (el.liveRefBar) el.liveRefBar.classList.remove('fading');
          }, Math.max(40, Math.round(ms * 0.45)));
        } else {
          el.liveVerseText.innerHTML = buildVerseHtml(state.live);
          applyDualRefToMonitor(state.live, el.liveRefBar, el.liveReference, el.liveTranslation);
          fitMiniText(el.liveVerseWrap, el.liveVerseText, el.liveStage, el.liveRefBar, el.liveReference, el.liveTranslation);
          el.liveVerseText.classList.remove('fading');
          if (el.liveRefBar) el.liveRefBar.classList.remove('fading');
        }
      } else {
        el.liveVerseText.innerHTML = buildVerseHtml(state.live);
        applyDualRefToMonitor(state.live, el.liveRefBar, el.liveReference, el.liveTranslation);
        fitMiniText(el.liveVerseWrap, el.liveVerseText, el.liveStage, el.liveRefBar, el.liveReference, el.liveTranslation);
      }
    } else {
      lastLiveMonitorKey = '';
      if (liveMonitorFadeTimer) {
        window.clearTimeout(liveMonitorFadeTimer);
        liveMonitorFadeTimer = null;
      }
      el.liveVerseText.classList.remove('fading');
      if (el.liveRefBar) el.liveRefBar.classList.remove('fading');
      el.liveVerseText.innerHTML = '';
      el.liveReference.textContent = '';
      el.liveTranslation.textContent = '';
      if (el.liveRefBar) el.liveRefBar.style.display = '';
    }
    renderPreviewLightbox();

    // Buttons & state tag
    el.toggleBlackBtn.classList.toggle('active', !!state.live.isBlack);
    el.toggleClearBtn.classList.toggle('active', !!state.live.isCleared);

    if (state.live.isBlack) {
      el.liveStateTag.textContent = t('monitor.stateBlack');
      el.liveStateTag.classList.remove('hidden');
    } else if (state.live.isCleared) {
      el.liveStateTag.textContent = t('monitor.stateClear');
      el.liveStateTag.classList.remove('hidden');
    } else {
      el.liveStateTag.classList.add('hidden');
    }
  }

  // DUAL TRANSLATION HELPERS & AUTOMATIC PSALM ALIGNMENT
  function getSecondaryModule() {
    if (!state.secondaryModuleId || state.secondaryModuleId === state.activeModuleId) return null;
    if (isModuleHidden(state.secondaryModuleId)) return null;
    return state.modules.find(function (m) { return m.id === state.secondaryModuleId; }) || null;
  }

  function isDualActive() {
    return !!getSecondaryModule();
  }

  function resolveSecondaryVerse(pMod, sMod, bookId, chapter, verse) {
    var sBook = Parser.findBookInModule(sMod, bookId);
    if (!pMod || !sBook || !sBook.chapters || !Vers) return null;

    var mapped = Vers.resolveVerse(pMod, sMod, bookId, chapter, verse);
    if (!mapped) return null;
    if (mapped.headerOnly) return { headerOnly: true };

    var sChObj = sBook.chapters[String(mapped.chapter)];
    if (!sChObj) return null;

    var vStart = mapped.verseStart;
    var vEnd = mapped.verseEnd != null ? mapped.verseEnd : vStart;
    var verses = [];
    var texts = [];
    for (var v = vStart; v <= vEnd; v++) {
      if (sChObj[String(v)] !== undefined) {
        var part = String(sChObj[String(v)]).trim();
        if (part) {
          texts.push(part);
          verses.push({ verse: v, text: part, chapter: mapped.chapter });
        }
      }
    }
    if (texts.length === 0) return null;

    var sMeta = getBookById(bookId);
    var cleanSBookName = getCleanBookDisplayName(sMeta, sBook.name, sMod.language);
    return {
      text: texts.join(' '),
      verses: verses,
      reference: Parser.formatReference(cleanSBookName, mapped.chapter, vStart, vEnd),
      translation: getModuleShortName(sMod),
      chapter: mapped.chapter,
      verse: vStart,
      verseEnd: vEnd
    };
  }

  function resolveSecondaryRange(pMod, sMod, bookId, chapter, verseNums) {
    var sBook = Parser.findBookInModule(sMod, bookId);
    if (!pMod || !sBook || !sBook.chapters || !Vers || !Array.isArray(verseNums) || verseNums.length === 0) {
      return null;
    }

    var seen = Object.create(null);
    var mappedVerses = [];
    var chaptersSeen = [];
    var hasHeaderOnly = false;

    for (var i = 0; i < verseNums.length; i++) {
      var mapped = Vers.resolveVerse(pMod, sMod, bookId, chapter, verseNums[i]);
      if (!mapped) continue;
      if (mapped.headerOnly) {
        hasHeaderOnly = true;
        continue;
      }
      var sChObj = sBook.chapters[String(mapped.chapter)];
      if (!sChObj) continue;
      var vStart = mapped.verseStart;
      var vEnd = mapped.verseEnd != null ? mapped.verseEnd : vStart;
      for (var v = vStart; v <= vEnd; v++) {
        var key = mapped.chapter + ':' + v;
        if (seen[key] || sChObj[String(v)] === undefined) continue;
        var part = String(sChObj[String(v)]).trim();
        if (!part) continue;
        seen[key] = true;
        if (chaptersSeen.indexOf(mapped.chapter) === -1) {
          chaptersSeen.push(mapped.chapter);
        }
        mappedVerses.push({ chapter: mapped.chapter, verse: v, text: part });
      }
    }

    if (mappedVerses.length === 0) {
      return hasHeaderOnly ? { headerOnly: true } : null;
    }

    var sMeta = getBookById(bookId);
    var cleanSBookName = getCleanBookDisplayName(sMeta, sBook.name, sMod.language);
    var hasChapterSpan = chaptersSeen.length > 1;
    var refStr = '';
    var versesOut = mappedVerses;

    if (hasChapterSpan) {
      var first = mappedVerses[0];
      var last = mappedVerses[mappedVerses.length - 1];
      refStr = cleanSBookName + ' ' + first.chapter + ':' + first.verse + '–' + last.chapter + ':' + last.verse;
      versesOut = mappedVerses.map(function (mv) {
        return {
          chapter: mv.chapter,
          verse: mv.verse,
          chapterLabel: mv.chapter + ':' + mv.verse,
          text: mv.text
        };
      });
    } else {
      var onlyCh = mappedVerses[0].chapter;
      var onlyNums = mappedVerses.map(function (mv) { return mv.verse; }).sort(function (a, b) { return a - b; });
      refStr = cleanSBookName + ' ' + onlyCh + ':' + formatVerseNumbersList(onlyNums);
      versesOut = mappedVerses.slice().sort(function (a, b) { return a.verse - b.verse; });
    }

    return {
      text: joinVersesPlainText(versesOut),
      verses: versesOut,
      reference: refStr,
      translation: getModuleShortName(sMod),
      chapter: mappedVerses[0].chapter,
      verse: versesOut[0].verse,
      verseEnd: versesOut[versesOut.length - 1].verse,
      hasChapterSpan: hasChapterSpan
    };
  }

  function getSlideVerseNumbers(slide) {
    return Renderer.getSlideVerseNumbers(slide);
  }

  function formatVerseNumbersList(nums) {
    if (!nums || nums.length === 0) return '';
    var parts = [];
    var start = nums[0];
    var prev = nums[0];
    for (var i = 1; i < nums.length; i++) {
      if (nums[i] === prev + 1) {
        prev = nums[i];
      } else {
        parts.push(start === prev ? String(start) : (start + '–' + prev));
        start = nums[i];
        prev = nums[i];
      }
    }
    parts.push(start === prev ? String(start) : (start + '–' + prev));
    return parts.join(', ');
  }

  function joinVersesPlainText(verses) {
    if (!Array.isArray(verses) || verses.length === 0) return '';
    var out = '';
    for (var i = 0; i < verses.length; i++) {
      var curText = String(verses[i].text || '').trim();
      if (i === 0) {
        out = curText;
      } else {
        var prevNum = Number(verses[i - 1].verse);
        var curNum = Number(verses[i].verse);
        var hasGap = !isNaN(prevNum) && !isNaN(curNum) && (curNum > prevNum + 1);
        out += (hasGap ? ' ... ' : ' ') + curText;
      }
    }
    return out;
  }

  function enrichSlideWithSecondary(slide) {
    if (!slide) return null;
    var copy = Object.assign({}, slide, { secondary: null, secondaryNote: null });
    var pMod = getActiveModule();
    var sMod = getSecondaryModule();
    if (!pMod || !sMod || !copy.bookId) return copy;

    var verseNums = getSlideVerseNumbers(copy);
    if (verseNums.length > MAX_DUAL_SELECTED_VERSES) {
      copy.secondaryNote = 'range';
      return copy;
    }
    var resolved = verseNums.length > 1
      ? resolveSecondaryRange(pMod, sMod, copy.bookId, copy.chapter, verseNums)
      : resolveSecondaryVerse(pMod, sMod, copy.bookId, copy.chapter, copy.verseStart);
    if (resolved && resolved.headerOnly) {
      copy.secondaryNote = 'headerOnly';
    } else if (resolved) {
      copy.secondary = resolved;
    } else {
      copy.secondaryNote = 'missing';
    }
    return copy;
  }

  function resolveSlideInActiveModule(slide) {
    if (!slide || !slide.bookId) return slide;
    var mod = getActiveModule();
    if (!mod) return enrichSlideWithSecondary(slide);
    if (slide.moduleId && slide.moduleId === mod.id && slide.translation === getModuleShortName(mod)) {
      return enrichSlideWithSecondary(slide);
    }

    var pBook = Parser.findBookInModule(mod, slide.bookId);
    if (!pBook || !pBook.chapters) {
      return enrichSlideWithSecondary(slide);
    }

    var srcVers = slide.versification || null;
    var dstVers = mod.versification || (Vers && Vers.isSynodalPsalms(mod) ? 'synodal' : 'western');
    var targetCh = Number(slide.chapter);
    var srcNums = getSlideVerseNumbers(slide);
    var targetNums = srcNums.slice();

    if (slide.bookId === 'PSA' && srcVers && dstVers && srcVers !== dstVers) {
      var fakeSrcPsa = srcVers === 'synodal'
        ? { books: [{ id: 'PSA', chapters: { '22': { '1': 'x', '2': 'x', '3': 'x', '4': 'x', '5': 'x', '6': 'x' }, '23': { '1': 'x', '2': 'x', '3': 'x', '4': 'x', '5': 'x', '6': 'x', '7': 'x', '8': 'x', '9': 'x', '10': 'x' } } }] }
        : { books: [{ id: 'PSA', chapters: { '22': { '1': 'x', '2': 'x', '3': 'x', '4': 'x', '5': 'x', '6': 'x', '7': 'x', '8': 'x', '9': 'x', '10': 'x' }, '23': { '1': 'x', '2': 'x', '3': 'x', '4': 'x', '5': 'x', '6': 'x' } } }] };
      if (Vers && typeof Vers.resolvePosition === 'function') {
        var mappedCh = null;
        var mappedNums = [];
        var seenM = Object.create(null);
        srcNums.forEach(function (vn) {
          var pos = Vers.resolvePosition(fakeSrcPsa, mod, slide.bookId, targetCh, vn);
          if (pos) {
            if (mappedCh === null) mappedCh = pos.chapter;
            if (pos.chapter === mappedCh) {
              var endV = pos.verseEnd != null ? pos.verseEnd : pos.verseStart;
              for (var k = pos.verseStart; k <= endV; k++) {
                if (!seenM[k]) {
                  seenM[k] = true;
                  mappedNums.push(k);
                }
              }
            }
          }
        });
        if (mappedCh !== null && mappedNums.length > 0) {
          targetCh = mappedCh;
          targetNums = mappedNums.sort(function (a, b) { return a - b; });
        }
      }
    }

    var chObj = pBook.chapters[String(targetCh)];
    if (!chObj) {
      return enrichSlideWithSecondary(slide);
    }
    var resolvedVerses = [];
    for (var i = 0; i < targetNums.length; i++) {
      var vn = targetNums[i];
      if (chObj[String(vn)] !== undefined) {
        resolvedVerses.push({ verse: vn, text: String(chObj[String(vn)]) });
      }
    }
    if (resolvedVerses.length === 0) {
      return enrichSlideWithSecondary(slide);
    }
    return buildSlide(pBook.id, pBook.name, targetCh, resolvedVerses);
  }

  // SELECTION / PREVIEW / LIVE ACTIONS
  function buildSlide(bookId, bookName, chapter, verses) {
    var mod = getActiveModule();
    var meta = getBookById(bookId);
    var cleanName = getCleanBookDisplayName(meta, bookName, mod && mod.language);
    var sorted = verses.slice().sort(function (a, b) { return Number(a.verse) - Number(b.verse); });
    var vNums = sorted.map(function (v) { return Number(v.verse); });
    var vStart = vNums[0];
    var vEnd = vNums[vNums.length - 1];
    return enrichSlideWithSecondary({
      moduleId: mod ? mod.id : '',
      versification: mod ? (mod.versification || (Vers && Vers.isSynodalPsalms(mod) ? 'synodal' : 'western')) : '',
      bookId: bookId,
      bookName: cleanName,
      chapter: chapter,
      verseStart: vStart,
      verseEnd: vEnd,
      reference: cleanName + ' ' + chapter + ':' + formatVerseNumbersList(vNums),
      verses: sorted,
      text: joinVersesPlainText(sorted),
      translation: mod ? getModuleShortName(mod) : ''
    });
  }

  function setPreview(slide, scrollNav, opts) {
    if (!slide) return;
    state.preview = enrichSlideWithSecondary(slide);
    state.previewFromHistory = !!(opts && opts.fromHistory);
    if (scrollNav && slide.bookId) {
      state.activeBookId = slide.bookId;
      state.activeChapter = slide.chapter;
      updateBookPickerButton();
    }
    renderVersesList(!!scrollNav);
    renderHistory();
    renderMonitors();
  }

  function recordHistory(slide) {
    if (!slide || !slide.reference) return;
    state.history = state.history.filter(function (h) {
      return !(h.bookId === slide.bookId && h.chapter === slide.chapter &&
        h.verseStart === slide.verseStart && h.verseEnd === slide.verseEnd);
    });
    state.history.unshift(Object.assign({}, slide));
    if (state.history.length > 50) state.history.length = 50;
    persistState();
    renderHistory();
  }

  function sendToLive(slide, unhide, opts) {
    var rawTarget = slide || state.preview;
    if (!rawTarget || !rawTarget.reference) {
      showToast(t('toast.chooseVerseFirst'));
      return;
    }
    var target = enrichSlideWithSecondary(rawTarget);
    var shouldUnhide = (unhide !== false);
    state.live = Object.assign({}, target, {
      isBlack: shouldUnhide ? false : state.live.isBlack,
      isCleared: shouldUnhide ? false : state.live.isCleared
    });
    if (!(opts && opts.skipHistoryReorder)) {
      recordHistory(state.live);
    }
    renderVersesList();
    renderHistory();
    renderMonitors();
    pushLiveToProjector();
  }

  function stepLive(delta) {
    var mod = getActiveModule();
    var base = (state.live && state.live.reference) ? state.live : state.preview;
    if (!mod || !base || !base.bookId) return;
    var next = Parser.stepVerse(mod, base, delta);
    if (!next) {
      showToast(delta > 0 ? t('toast.lastVerse') : t('toast.firstVerse'));
      return;
    }
    next.translation = getModuleShortName(mod);
    next = enrichSlideWithSecondary(next);
    state.activeBookId = next.bookId;
    state.activeChapter = next.chapter;
    state.preview = Object.assign({}, next);
    state.previewFromHistory = false;
    state.live = Object.assign({}, next, {
      isBlack: state.live.isBlack,
      isCleared: state.live.isCleared
    });
    recordHistory(state.live);
    updateBookPickerButton();
    renderVersesList('nearest');
    renderMonitors();
    pushLiveToProjector();
  }

  function handleSendLiveTrigger() {
    if (isLiveVisible() && isSameRenderedSlide(state.preview, state.live)) {
      toggleClear();
      return;
    }
    sendToLive(state.preview, true, { skipHistoryReorder: !!state.previewFromHistory });
  }

  function toggleBlack() {
    state.live.isBlack = !state.live.isBlack;
    if (state.live.isBlack) state.live.isCleared = false;
    updateVersesSelection(false);
    renderHistory();
    renderMonitors();
    pushLiveToProjector();
  }

  function toggleClear() {
    state.live.isCleared = !state.live.isCleared;
    if (state.live.isCleared) state.live.isBlack = false;
    updateVersesSelection(false);
    renderHistory();
    renderMonitors();
    pushLiveToProjector();
  }

  function isSlidePinned(slide) {
    if (!slide || !slide.bookId) return false;
    return state.pinned.some(function (p) { return isSameSlide(p, slide); });
  }

  function isRangeSlide(slide) {
    return !!(slide && getSlideVerseNumbers(slide).length > 1);
  }

  function ensureSlideInHistory(slide) {
    if (!slide || !slide.reference) return;
    var exists = state.history.some(function (h) { return isSameSlide(h, slide); });
    if (!exists) {
      state.history.unshift(Object.assign({}, slide));
      if (state.history.length > 50) state.history.length = 50;
    }
  }

  function togglePinSlide(slide) {
    if (!slide || !slide.reference) return;
    var idx = state.pinned.findIndex(function (p) { return isSameSlide(p, slide); });
    if (idx !== -1) {
      var removed = state.pinned.splice(idx, 1)[0];
      ensureSlideInHistory(removed);
      persistState();
      renderHistory();
      updateVersesSelection(false);
      return;
    }
    if (isRangeSlide(slide)) return;
    if (state.pinned.length >= MAX_PINNED) {
      showToast(t('toast.pinLimit', { n: MAX_PINNED }), 'error');
      return;
    }
    state.pinned.push(Object.assign({}, slide));
    ensureSlideInHistory(slide);
    persistState();
    renderHistory();
    updateVersesSelection(false);
  }

  // NAVIGATION RENDERING
  function openModuleDropdown() {
    if (!el.moduleDropdown || !el.modulePickerBtn) return;
    hideContextMenu();
    hideRefDropdown();
    hideTextDropdown();
    dualDropdownMode = !!getSecondaryModule();
    renderModuleSelect();
    moduleDropdownOpen = true;
    el.moduleDropdown.classList.remove('hidden');
    el.modulePickerBtn.setAttribute('aria-expanded', 'true');
  }

  function closeModuleDropdown() {
    moduleDropdownOpen = false;
    if (el.moduleDropdown) el.moduleDropdown.classList.add('hidden');
    if (el.modulePickerBtn) el.modulePickerBtn.setAttribute('aria-expanded', 'false');
  }

  function relocateActivePosition(oldMod, newMod) {
    if (!oldMod || !newMod || oldMod.id === newMod.id || !Vers) return;
    if (state.preview && state.preview.bookId) {
      var isMulti = (Array.isArray(state.preview.verses) && state.preview.verses.length > 1) ||
        (state.preview.verseEnd != null && state.preview.verseStart != null && state.preview.verseEnd > state.preview.verseStart);
      if (!isMulti) {
        var pos = Vers.resolvePosition(oldMod, newMod, state.preview.bookId, state.preview.chapter, state.preview.verseStart);
        if (pos) {
          state.preview.chapter = pos.chapter;
          state.preview.verseStart = pos.verseStart;
          state.preview.verseEnd = pos.verseEnd != null ? pos.verseEnd : pos.verseStart;
          state.preview.verses = null;
        }
      } else {
        var nums = getSlideVerseNumbers(state.preview);
        var mappedCh = null;
        var mappedNums = [];
        var seen = {};
        nums.forEach(function (vn) {
          var r = Vers.resolvePosition(oldMod, newMod, state.preview.bookId, state.preview.chapter, vn);
          if (r) {
            if (mappedCh === null) mappedCh = r.chapter;
            if (r.chapter === mappedCh) {
              var endV = r.verseEnd != null ? r.verseEnd : r.verseStart;
              for (var k = r.verseStart; k <= endV; k++) {
                if (!seen[k]) {
                  seen[k] = true;
                  mappedNums.push(k);
                }
              }
            }
          }
        });
        if (mappedCh !== null && mappedNums.length > 0) {
          mappedNums.sort(function (a, b) { return a - b; });
          state.preview.chapter = mappedCh;
          state.preview.verseStart = mappedNums[0];
          state.preview.verseEnd = mappedNums[mappedNums.length - 1];
          state.preview.verses = mappedNums.map(function (n) { return { verse: n, text: '' }; });
        }
      }
    }

    if (state.activeBookId) {
      if (state.preview && state.preview.bookId === state.activeBookId && state.preview.chapter) {
        state.activeChapter = state.preview.chapter;
      } else {
        state.activeChapter = Vers.mapChapter(oldMod, newMod, state.activeBookId, state.activeChapter);
      }
    }
  }

  function refreshPreviewInActivePair() {
    var mod = getActiveModule();
    if (!mod || !state.preview || !state.preview.bookId) return;
    var pBook = Parser.findBookInModule(mod, state.preview.bookId);
    var pCh = pBook && pBook.chapters ? pBook.chapters[String(state.preview.chapter)] : null;
    if (pCh) {
      var refreshedVerses = [];
      getSlideVerseNumbers(state.preview).forEach(function (vn) {
        if (pCh[String(vn)] !== undefined) {
          refreshedVerses.push({ verse: vn, text: String(pCh[String(vn)]) });
        }
      });
      if (refreshedVerses.length > 0) {
        state.preview = buildSlide(pBook.id, pBook.name, state.preview.chapter, refreshedVerses);
        return;
      }
    }
    state.preview = enrichSlideWithSecondary(state.preview);
  }

  function syncLiveFromPreviewIfMatched(shouldSyncLive) {
    if (!shouldSyncLive || !state.preview) return;
    state.live = Object.assign({}, state.preview, {
      isBlack: !!state.live.isBlack,
      isCleared: !!state.live.isCleared
    });
    renderHistory();
    pushLiveToProjector();
  }

  var moduleSwitchSeq = 0;

  function ensurePairLoaded(primaryId, secondaryId) {
    var protect = [primaryId, secondaryId].filter(Boolean);
    var tasks = [];
    if (primaryId) {
      var pMod = state.modules.find(function (m) { return m.id === primaryId; });
      if (pMod) tasks.push(Store.ensureModuleLoaded(pMod, protect));
    }
    if (secondaryId && secondaryId !== primaryId) {
      var sMod = state.modules.find(function (m) { return m.id === secondaryId; });
      if (sMod) tasks.push(Store.ensureModuleLoaded(sMod, protect));
    }
    return Promise.all(tasks);
  }

  function selectModuleById(modId, opts) {
    if (!modId || modId === state.activeModuleId) return Promise.resolve();
    var shouldSyncLive = !(opts && opts.skipLiveSync) && !!(state.live && state.live.reference && state.preview && isSameSlide(state.preview, state.live));
    var oldPrimary = getActiveModule();
    if (modId === state.secondaryModuleId) {
      state.secondaryModuleId = state.activeModuleId;
      state.lastSecondaryModuleId = state.secondaryModuleId;
    }
    state.activeModuleId = modId;
    persistState();
    renderModuleSelect();

    var seq = ++moduleSwitchSeq;
    return ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
      if (seq !== moduleSwitchSeq) return;
      var mod = getActiveModule();
      if (mod && Array.isArray(mod.books) && !Parser.findBookInModule(mod, state.activeBookId) && mod.books.length > 0) {
        state.activeBookId = mod.books[0].id;
        var chs = Object.keys(mod.books[0].chapters || {}).map(Number).sort(function (a, b) { return a - b; });
        state.activeChapter = chs[0] || 1;
      } else if (oldPrimary && mod) {
        relocateActivePosition(oldPrimary, mod);
      }

      refreshPreviewInActivePair();
      syncLiveFromPreviewIfMatched(shouldSyncLive);
      renderModuleSelect();
      renderAppearanceControls();
      updateBookPickerButton();
      renderVersesList(false, true);
      renderMonitors();
      if (bookPickerOpen) openBookPicker();
    }).catch(function (err) {
      showToast((err && err.message) || t('toast.moduleImportError'), 'error');
    });
  }

  function swapTranslationPair() {
    var secMod = getSecondaryModule();
    if (!secMod) return;
    var shouldSyncLive = !!(state.live && state.live.reference && state.preview && isSameSlide(state.preview, state.live));
    var oldPrimary = getActiveModule();
    var oldPrimaryId = state.activeModuleId;
    var oldSecId = secMod.id;

    state.activeModuleId = oldSecId;
    state.secondaryModuleId = oldPrimaryId;
    state.lastSecondaryModuleId = oldPrimaryId;

    var seq = ++moduleSwitchSeq;
    ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
      if (seq !== moduleSwitchSeq) return;
      if (oldPrimary) {
        relocateActivePosition(oldPrimary, secMod);
      }

      persistState();
      refreshPreviewInActivePair();
      syncLiveFromPreviewIfMatched(shouldSyncLive);
      renderModuleSelect();
      renderAppearanceControls();
      updateBookPickerButton();
      renderVersesList(false, true);
      renderMonitors();
    });
  }

  function getVisibleModules() {
    var visible = state.modules.filter(function (mod) { return !isModuleHidden(mod.id); });
    return visible.length > 0 ? visible : state.modules.slice();
  }

  function setDualDropdownMode(on) {
    var visible = getVisibleModules();
    var shouldSyncLive = !!(state.live && state.live.reference && state.preview && isSameSlide(state.preview, state.live));
    dualDropdownMode = !!on && visible.length > 1;
    state.secondaryModuleId = null;
    persistState();
    renderModuleSelect();

    var seq = ++moduleSwitchSeq;
    ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
      if (seq !== moduleSwitchSeq) return;
      if (state.preview) {
        state.preview = enrichSlideWithSecondary(state.preview);
      }
      syncLiveFromPreviewIfMatched(shouldSyncLive);
      renderModuleSelect();
      renderAppearanceControls();
      renderMonitors();
    });
  }

  function toggleCheckboxTranslation(id) {
    if (!id) return;
    var shouldSyncLive = !!(state.live && state.live.reference && state.preview && isSameSlide(state.preview, state.live));
    var secMod = getSecondaryModule();
    if (id === state.activeModuleId) {
      if (!secMod) return;
      var oldPrimary = getActiveModule();
      state.activeModuleId = secMod.id;
      state.secondaryModuleId = null;
      persistState();
      renderModuleSelect();
      var seq1 = ++moduleSwitchSeq;
      ensurePairLoaded(state.activeModuleId, null).then(function () {
        if (seq1 !== moduleSwitchSeq) return;
        var mod = getActiveModule();
        if (mod && Array.isArray(mod.books) && !Parser.findBookInModule(mod, state.activeBookId) && mod.books.length > 0) {
          state.activeBookId = mod.books[0].id;
          var chs = Object.keys(mod.books[0].chapters || {}).map(Number).sort(function (a, b) { return a - b; });
          state.activeChapter = chs[0] || 1;
        } else if (oldPrimary && mod) {
          relocateActivePosition(oldPrimary, mod);
        }
        refreshPreviewInActivePair();
        syncLiveFromPreviewIfMatched(shouldSyncLive);
        renderModuleSelect();
        renderAppearanceControls();
        updateBookPickerButton();
        renderVersesList(false, true);
        renderMonitors();
        if (bookPickerOpen) openBookPicker();
      });
      return;
    }
    if (secMod && id === secMod.id) {
      state.secondaryModuleId = null;
    } else {
      state.secondaryModuleId = id;
      state.lastSecondaryModuleId = id;
    }
    persistState();
    renderModuleSelect();
    var seq2 = ++moduleSwitchSeq;
    ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
      if (seq2 !== moduleSwitchSeq) return;
      if (state.preview) {
        state.preview = enrichSlideWithSecondary(state.preview);
      }
      syncLiveFromPreviewIfMatched(shouldSyncLive);
      renderModuleSelect();
      renderAppearanceControls();
      renderMonitors();
    });
  }

  function renderModuleSelect() {
    var visible = getVisibleModules();

    if (visible.length > 0 && !visible.some(function (m) { return m.id === state.activeModuleId; })) {
      state.activeModuleId = visible[0].id;
    }
    if (state.secondaryModuleId &&
        (state.secondaryModuleId === state.activeModuleId ||
         !visible.some(function (m) { return m.id === state.secondaryModuleId; }))) {
      state.secondaryModuleId = null;
    }

    var activeMod = visible.find(function (m) { return m.id === state.activeModuleId; }) || visible[0] || null;
    var secMod = getSecondaryModule();
    if (secMod) dualDropdownMode = true;
    else if (visible.length <= 1) dualDropdownMode = false;

    if (el.modulePickerLabel) {
      if (activeMod && secMod) {
        el.modulePickerLabel.innerHTML = escapeHtml(getModuleShortName(activeMod)) +
          '<span class="dual-pill-sep">+</span>' +
          '<span class="dual-pill-sec">' + escapeHtml(getModuleShortName(secMod)) + '</span>';
      } else {
        el.modulePickerLabel.textContent = activeMod ? activeMod.name : t('topbar.translationDefault');
      }
    }
    if (el.modulePickerBtn) {
      el.modulePickerBtn.classList.toggle('has-dual', !!secMod);
      if (activeMod && secMod) {
        el.modulePickerBtn.title = activeMod.name + ' + ' + secMod.name;
      } else if (activeMod) {
        el.modulePickerBtn.title = activeMod.name;
      } else {
        el.modulePickerBtn.title = t('topbar.translationTitle');
      }
    }
    if (!el.moduleDropdown) return;

    var parts = [];
    if (visible.length > 1) {
      parts.push('<div class="module-dd-header">' +
        '<label class="module-dd-switch-row">' +
        '<span class="switch-toggle switch-toggle-sm">' +
        '<input type="checkbox" data-dual-switch' + (dualDropdownMode ? ' checked' : '') + '>' +
        '<span class="switch-slider"></span>' +
        '</span>' +
        '<span>' + escapeHtml(t('topbar.parallelTranslation')) + '</span>' +
        '</label>' +
        (dualDropdownMode && secMod
          ? '<button type="button" class="module-dd-swap" data-action="swap-pair" title="' + escapeHtml(t('topbar.swapTranslationsTitle')) + '">' +
            getUiIconSvg('swap') + '<span>' + escapeHtml(t('topbar.swapTranslations')) + '</span></button>'
          : '') +
        '</div>');
    }

    parts.push('<div class="module-dd-list">');
    if (!dualDropdownMode) {
      visible.forEach(function (mod) {
        var isAct = mod.id === state.activeModuleId;
        var shortName = getModuleShortName(mod);
        var tip = (shortName && shortName !== mod.name) ? (mod.name + ' (' + shortName + ')') : mod.name;
        parts.push('<label class="module-check-row module-radio-row' + (isAct ? ' is-checked' : '') + '" data-mod-id="' + escapeHtml(mod.id) + '" title="' + escapeHtml(tip) + '" role="option" aria-selected="' + (isAct ? 'true' : 'false') + '">' +
          '<input type="radio" name="active-module-radio" class="module-checkbox" data-radio-mod-id="' + escapeHtml(mod.id) + '"' + (isAct ? ' checked' : '') + '>' +
          '<span class="module-check-label">' + escapeHtml(mod.name) + '</span>' +
          '</label>');
      });
    } else {
      visible.forEach(function (mod) {
        var isP = mod.id === state.activeModuleId;
        var isS = !!(secMod && mod.id === secMod.id);
        var isChecked = isP || isS;
        var isLastLocked = isP && !secMod;
        var posBadge = '';
        var isCols = getDualLayout() === 'columns';
        if (isP) posBadge = '<span class="badge-pos-top">' + escapeHtml(t(isCols ? 'topbar.posLeft' : 'topbar.posTop')) + '</span>';
        else if (isS) posBadge = '<span class="badge-pos-bottom">' + escapeHtml(t(isCols ? 'topbar.posRight' : 'topbar.posBottom')) + '</span>';
        parts.push('<label class="module-check-row' + (isChecked ? ' is-checked' : '') + '">' +
          '<input type="checkbox" class="module-checkbox" data-check-mod-id="' + escapeHtml(mod.id) + '"' + (isChecked ? ' checked' : '') + (isLastLocked ? ' disabled' : '') + '>' +
          '<span class="module-check-label">' + escapeHtml(mod.name) + '</span>' +
          posBadge +
          '</label>');
      });
    }
    parts.push('</div>');
    parts.push('<div class="module-dd-footer">' +
      '<button type="button" class="module-dd-add-btn" data-action="open-manage-translations">' +
      escapeHtml(t('topbar.manageTranslations')) +
      '</button></div>');

    el.moduleDropdown.innerHTML = parts.join('');

    var dualSwitch = el.moduleDropdown.querySelector('[data-dual-switch]');
    if (dualSwitch) {
      dualSwitch.addEventListener('change', function (evt) {
        evt.stopPropagation();
        setDualDropdownMode(dualSwitch.checked);
      });
    }

    el.moduleDropdown.querySelectorAll('[data-mod-id]').forEach(function (btn) {
      btn.addEventListener('click', function (evt) {
        evt.preventDefault();
        evt.stopPropagation();
        var id = btn.getAttribute('data-mod-id');
        closeModuleDropdown();
        selectModuleById(id);
      });
    });

    el.moduleDropdown.querySelectorAll('[data-check-mod-id]').forEach(function (cb) {
      cb.addEventListener('change', function (evt) {
        evt.stopPropagation();
        toggleCheckboxTranslation(cb.getAttribute('data-check-mod-id'));
      });
    });

    var swapBtn = el.moduleDropdown.querySelector('[data-action="swap-pair"]');
    if (swapBtn) {
      swapBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        swapTranslationPair();
      });
    }

    var manageTrBtn = el.moduleDropdown.querySelector('[data-action="open-manage-translations"]');
    if (manageTrBtn) {
      manageTrBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        closeModuleDropdown();
        openSettings('translations');
      });
    }
  }

  function getGroupAccentColor(group) {
    var grp = BOOK_GROUPS[group];
    return grp && grp.color ? grp.color : '#64748b';
  }

  function getAvailableBookIds(mod) {
    var ids = [];
    if (!mod || !Array.isArray(mod.books)) return ids;
    var loadedSet = Object.create(null);
    mod.books.forEach(function (b) {
      if (b.chapters && Object.keys(b.chapters).length > 0) {
        loadedSet[String(b.id).toUpperCase()] = true;
      }
    });
    var seen = Object.create(null);
    BOOKS_META.forEach(function (bm) {
      if (loadedSet[bm.id]) {
        ids.push(bm.id);
        seen[bm.id] = true;
      }
    });
    mod.books.forEach(function (b) {
      var bid = String(b.id || '').toUpperCase();
      if (loadedSet[bid] && !seen[bid]) {
        ids.push(bid);
        seen[bid] = true;
      }
    });
    return ids;
  }

  function findAdjacentChapterTarget(delta) {
    var mod = getActiveModule();
    var modBook = Parser.findBookInModule(mod, state.activeBookId);
    if (!modBook || !modBook.chapters) return null;
    var chKeys = Object.keys(modBook.chapters).map(Number).filter(function (n) { return !isNaN(n); }).sort(function (a, b) { return a - b; });
    var chIdx = chKeys.indexOf(state.activeChapter);
    if (chIdx !== -1 && chIdx + delta >= 0 && chIdx + delta < chKeys.length) {
      return { bookId: modBook.id, chapter: chKeys[chIdx + delta] };
    }
    var availIds = getAvailableBookIds(mod);
    var bIdx = availIds.indexOf(String(state.activeBookId).toUpperCase());
    if (bIdx === -1 || bIdx + delta < 0 || bIdx + delta >= availIds.length) return null;
    var nextBookId = availIds[bIdx + delta];
    var nextBook = Parser.findBookInModule(mod, nextBookId);
    if (!nextBook || !nextBook.chapters) return null;
    var nextChs = Object.keys(nextBook.chapters).map(Number).filter(function (n) { return !isNaN(n); }).sort(function (a, b) { return a - b; });
    if (nextChs.length === 0) return null;
    return { bookId: nextBook.id, chapter: delta > 0 ? nextChs[0] : nextChs[nextChs.length - 1] };
  }

  function stepChapter(delta) {
    var target = findAdjacentChapterTarget(delta);
    if (!target) return;
    state.activeBookId = target.bookId;
    state.activeChapter = target.chapter;
    state.rangeAnchorVerse = null;
    updateBookPickerButton();
    renderVersesList(false);
    el.versesList.scrollTop = 0;
  }

  function updateBookPickerButton() {
    var mod = getActiveModule();
    var modBook = Parser.findBookInModule(mod, state.activeBookId);
    if (!modBook || !modBook.chapters) {
      el.bookPickerBtnLabel.textContent = t('nav.chooseBook');
      if (el.prevChapterBtn) el.prevChapterBtn.disabled = true;
      if (el.nextChapterBtn) el.nextChapterBtn.disabled = true;
      return;
    }
    var chKeys = Object.keys(modBook.chapters).map(Number).sort(function (a, b) { return a - b; });
    if (chKeys.length > 0 && chKeys.indexOf(state.activeChapter) === -1) {
      state.activeChapter = chKeys[0];
    }
    var meta = getBookById(state.activeBookId);
    var cleanTitle = getCleanBookDisplayName(meta, modBook.name, mod && mod.language);
    el.bookPickerBtnLabel.textContent = cleanTitle + ' ' + state.activeChapter;
    if (el.prevChapterBtn) el.prevChapterBtn.disabled = !findAdjacentChapterTarget(-1);
    if (el.nextChapterBtn) el.nextChapterBtn.disabled = !findAdjacentChapterTarget(1);
  }

  function clearFlyoutHideTimer() {
    if (flyoutHideTimer) {
      window.clearTimeout(flyoutHideTimer);
      flyoutHideTimer = null;
    }
    if (aimSwitchTimer) {
      window.clearTimeout(aimSwitchTimer);
      aimSwitchTimer = null;
    }
  }

  function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
    var d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    var d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    var d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    var hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    var hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  }

  function isMovingTowardFlyout(curX, curY) {
    if (el.chaptersFlyout.classList.contains('hidden') || mouseHistory.length < 2) return false;
    var now = Date.now();
    var prev = null;
    for (var i = 0; i < mouseHistory.length; i++) {
      if (now - mouseHistory[i].t <= 220) {
        prev = mouseHistory[i];
        break;
      }
    }
    if (!prev) return false;
    var flyRect = el.chaptersFlyout.getBoundingClientRect();
    var edgeX;
    if (prev.x <= flyRect.left) edgeX = flyRect.left;
    else if (prev.x >= flyRect.right) edgeX = flyRect.right;
    else return false;

    var closer = Math.abs(curX - edgeX) < Math.abs(prev.x - edgeX);
    if (!closer) return false;

    return pointInTriangle(
      curX, curY,
      prev.x, prev.y,
      edgeX, flyRect.top - 18,
      edgeX, flyRect.bottom + 18
    );
  }

  function scheduleFlyoutHide() {
    if (pinnedBookId) return;
    if (flyoutHideTimer) window.clearTimeout(flyoutHideTimer);
    flyoutHideTimer = window.setTimeout(function () {
      if (!pinnedBookId) {
        hideChaptersFlyout();
      }
    }, 150);
  }

  function updateBookRowStates() {
    var rows = el.bookPickerModal.querySelectorAll('.book-picker-row');
    rows.forEach(function (row) {
      var id = row.getAttribute('data-book-id');
      row.classList.toggle('active', id === state.activeBookId);
      row.classList.toggle('pinned', id === pinnedBookId);
      row.classList.toggle('hovered', id === flyoutBookId && id !== pinnedBookId);
    });
  }

  function hideChaptersFlyout() {
    clearFlyoutHideTimer();
    flyoutBookId = null;
    el.chaptersFlyout.classList.add('hidden');
    el.chaptersFlyout.innerHTML = '';
    updateBookRowStates();
  }

  function showChaptersFlyout(bookId, anchorRowEl) {
    clearFlyoutHideTimer();
    var mod = getActiveModule();
    var modBook = Parser.findBookInModule(mod, bookId);
    if (!modBook || !modBook.chapters) return;

    var chKeys = Object.keys(modBook.chapters)
      .map(Number)
      .filter(function (n) { return !isNaN(n); })
      .sort(function (a, b) { return a - b; });
    if (chKeys.length === 0) return;

    flyoutBookId = bookId;
    updateBookRowStates();

    var html = '<div class="chapters-flyout-grid">' +
      chKeys.map(function (ch) {
        var isCurrent = (String(bookId || '').toUpperCase() === String(state.activeBookId || '').toUpperCase() && Number(ch) === Number(state.activeChapter));
        return '<button type="button" class="chapter-flyout-btn' + (isCurrent ? ' active' : '') + '" data-ch="' + ch + '">' + ch + '</button>';
      }).join('') +
      '</div>';

    el.chaptersFlyout.innerHTML = html;
    el.chaptersFlyout.classList.remove('hidden');
    var activeFlyoutCh = el.chaptersFlyout.querySelector('.chapter-flyout-btn.active');
    if (activeFlyoutCh && activeFlyoutCh.scrollIntoView) {
      window.requestAnimationFrame(function () {
        try { activeFlyoutCh.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      });
    }

    // Position next to hovered/pinned book row, clamping to viewport (zoom-aware)
    var z = Number(state.uiZoom) || 1;
    var vw = window.innerWidth / z;
    var vh = window.innerHeight / z;
    var rect = anchorRowEl.getBoundingClientRect();
    var rLeft = rect.left / z;
    var rRight = rect.right / z;
    var rTop = rect.top / z;
    var fw = el.chaptersFlyout.offsetWidth || 316;
    var fh = el.chaptersFlyout.offsetHeight || 220;
    var pad = 12;

    var left = rRight + 4;
    if (left + fw > vw - pad) {
      left = rLeft - fw - 4;
    }
    if (left < pad) {
      left = Math.max(pad, Math.min(vw - fw - pad, rRight - Math.round(fw * 0.25)));
    }

    var top = rTop - 4;
    if (top + fh > vh - pad) {
      top = vh - fh - pad;
    }
    if (top < pad) top = pad;

    el.chaptersFlyout.style.left = Math.round(left) + 'px';
    el.chaptersFlyout.style.top = Math.round(top) + 'px';

    el.chaptersFlyout.querySelectorAll('.chapter-flyout-btn').forEach(function (btn) {
      btn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        var ch = parseInt(btn.getAttribute('data-ch'), 10);
        selectBookChapter(bookId, ch);
      });
    });
  }

  function selectBookChapter(bookId, ch) {
    state.activeBookId = bookId;
    state.activeChapter = ch;
    state.rangeAnchorVerse = null;
    updateBookPickerButton();
    renderVersesList(false);
    el.versesList.scrollTop = 0;
    closeBookPicker();
  }

  var VERBOSE_BOOK_RE = /^(the\s+(first|second|third|fourth|fifth|book|gospel|epistle|acts|revelation|song)\b|книга\s+|перш[ае]\s+|друг[ае]\s+|трет[єя]\s+|первое\s+|второе\s+|третье\s+|послание\b|послання\b|письмо\b|євангел[іи][яє]\b|евангелие\b|откровение\s+ап\.|одкриттє\b|одкровення\s+(апостола|йоана)|от\s+|к\s+|до\s+|від\s+|1-?е\s+|2-?е\s+|3-?е\s+)/i;

  function getCleanBookDisplayName(bookMeta, rawModName, modLang) {
    var lang = String(modLang || '').toLowerCase();
    var canon = getCanonicalBookNames ? getCanonicalBookNames(bookMeta, lang) : null;
    var canonName = (canon && canon.name) || (bookMeta && bookMeta.name) || rawModName || '';
    var raw = String(rawModName || '').trim();
    if (!raw) return canonName;
    if ((lang === 'uk' || lang === 'ru' || lang === 'en') && (raw.length > 22 || VERBOSE_BOOK_RE.test(raw))) {
      return canonName;
    }
    return raw;
  }

  function getBookShortLabel(book, bookNameMap, modLang) {
    var lang = String(modLang || '').toLowerCase();
    if (lang === 'uk' || lang === 'ru' || lang === 'en') {
      var canon = getCanonicalBookNames ? getCanonicalBookNames(book, lang) : null;
      if (canon && canon.shortName) return canon.shortName;
    }
    var modName = bookNameMap && bookNameMap[book.id];
    if (!modName || modName === book.name) return book.shortName;
    var stripped = String(modName)
      .replace(/^(the\s+(book|gospel|epistle|acts)\s+(of|according\s+to)\s+|the\s+|книга\s+(пророка\s+)?|послан[ия][ея]\s+(до\s+|к\s+)?|до\s+|від\s+|к\s+|от\s+)/i, '')
      .trim();
    var parts = (stripped || String(modName)).trim().split(/\s+/);
    if (parts.length >= 2 && /^[1-4]\.?$/.test(parts[0])) {
      var ord = parts[0].replace('.', '');
      var word = parts[1].replace(/[.,]+$/, '');
      return ord + ' ' + word.slice(0, 3);
    }
    var first = parts[0].replace(/[.,]+$/, '');
    if (!first) return book.shortEn || book.shortName;
    if (first.length <= 4) return first;
    return first.slice(0, 4);
  }

  function setBookPickerView(view, persist) {
    bookPickerView = (view === 'list') ? 'list' : 'tiles';
    state.bookPickerView = bookPickerView;
    if (el.bookPickerModal) {
      el.bookPickerModal.setAttribute('data-picker-view', bookPickerView);
    }
    if (el.bookPickerViewSwitch) {
      el.bookPickerViewSwitch.querySelectorAll('[data-picker-view-btn]').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-picker-view-btn') === bookPickerView);
      });
    }
    document.querySelectorAll('[data-book-picker-view]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-book-picker-view') === bookPickerView);
    });
    if (persist) {
      persistState();
      try {
        window.localStorage.setItem(BOOK_PICKER_VIEW_KEY, bookPickerView);
      } catch (e) {}
    }
    if (bookPickerOpen) {
      openBookPicker();
    }
  }

  function hideInlineChapters() {
    tilesSelectedBookId = null;
    if (el.bookPickerInlineChapters) {
      el.bookPickerInlineChapters.classList.add('hidden');
      el.bookPickerInlineChapters.innerHTML = '';
    }
    if (el.bookPickerModal) {
      el.bookPickerModal.querySelectorAll('.book-picker-tile.selected').forEach(function (tEl) {
        tEl.classList.remove('selected');
      });
    }
  }

  function showInlineChapters(bookId) {
    if (!el.bookPickerInlineChapters) return;
    var mod = getActiveModule();
    var modBook = Parser.findBookInModule(mod, bookId);
    if (!modBook || !modBook.chapters) {
      hideInlineChapters();
      return;
    }

    var chKeys = Object.keys(modBook.chapters)
      .map(Number)
      .filter(function (n) { return !isNaN(n); })
      .sort(function (a, b) { return a - b; });
    if (chKeys.length === 0) {
      hideInlineChapters();
      return;
    }

    tilesSelectedBookId = bookId;
    if (el.bookPickerModal) {
      el.bookPickerModal.querySelectorAll('.book-picker-tile').forEach(function (tEl) {
        tEl.classList.toggle('selected', tEl.getAttribute('data-book-id') === bookId);
      });
    }

    var meta = getBookById(bookId);
    var bookTitle = getCleanBookDisplayName(meta, modBook.name, mod && mod.language) || bookId;

    el.bookPickerInlineChapters.innerHTML =
      '<div class="book-picker-inline-head">' +
        '<div class="book-picker-inline-title">' +
          '<span>' + escapeHtml(bookTitle) + '</span>' +
          '<span class="book-picker-inline-meta">(' + escapeHtml(t('search.chaptersCount', { n: chKeys.length })) + ')</span>' +
        '</div>' +
        '<span class="book-picker-inline-meta">' + escapeHtml(t('picker.chooseChapter')) + '</span>' +
      '</div>' +
      '<div class="book-picker-inline-grid">' +
        chKeys.map(function (ch) {
          var isCurrent = (String(bookId || '').toUpperCase() === String(state.activeBookId || '').toUpperCase() && Number(ch) === Number(state.activeChapter));
          return '<button type="button" class="chapter-flyout-btn' + (isCurrent ? ' active' : '') + '" data-ch="' + ch + '">' + ch + '</button>';
        }).join('') +
      '</div>';

    el.bookPickerInlineChapters.classList.remove('hidden');
    var activeInlineCh = el.bookPickerInlineChapters.querySelector('.chapter-flyout-btn.active');
    if (activeInlineCh && activeInlineCh.scrollIntoView) {
      window.requestAnimationFrame(function () {
        try { activeInlineCh.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      });
    }

    el.bookPickerInlineChapters.querySelectorAll('.chapter-flyout-btn').forEach(function (btn) {
      btn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        var ch = parseInt(btn.getAttribute('data-ch'), 10);
        selectBookChapter(bookId, ch);
      });
    });
  }

  function buildBookRowHtml(book, loadedSet, bookNameMap) {
    var avail = !!loadedSet[book.id];
    var active = book.id === state.activeBookId;
    var displayName = bookNameMap[book.id] || book.name;
    var cls = 'book-picker-row' +
      (avail ? '' : ' unavailable') +
      (active ? ' active' : '');
    var titleAttr = avail ? '' : ' title="' + escapeHtml(t('picker.missingBook', { name: book.name })) + '"';
    return '<button type="button" class="' + cls + '" data-book-id="' + book.id + '" data-book-name="' + escapeHtml(displayName) + '" data-book-short="' + escapeHtml(getBookShortLabel(book, bookNameMap)) + '"' + titleAttr + '>' +
      '<span class="book-picker-name">' + escapeHtml(displayName) + '</span>' +
      '<span class="book-picker-arrow" aria-hidden="true">' + getUiIconSvg('chevron-right') + '</span>' +
      '</button>';
  }

  function renderBookPickerListSection(containerEl, books, loadedSet, bookNameMap) {
    var mid = Math.ceil(books.length / 2);
    var col1 = books.slice(0, mid);
    var col2 = books.slice(mid);

    function renderSubcol(list) {
      return list.map(function (b) {
        return buildBookRowHtml(b, loadedSet, bookNameMap);
      }).join('');
    }

    containerEl.innerHTML =
      '<div class="book-picker-subcol">' + renderSubcol(col1) + '</div>' +
      '<div class="book-picker-subcol">' + renderSubcol(col2) + '</div>';

    containerEl.querySelectorAll('.book-picker-row').forEach(function (row) {
      var bId = row.getAttribute('data-book-id');
      if (!loadedSet[bId]) {
        row.addEventListener('click', function (evt) {
          evt.stopPropagation();
          showToast(t('toast.missingBookInModule'));
        });
        return;
      }

      row.addEventListener('mouseenter', function (evt) {
        if (row.classList.contains('filter-dim')) return;
        if (pickerAwaitMouseMove) return;
        if (pinnedBookId && pinnedBookId !== bId) return;
        if (aimSwitchTimer) {
          window.clearTimeout(aimSwitchTimer);
          aimSwitchTimer = null;
        }
        if (flyoutBookId && flyoutBookId !== bId && isMovingTowardFlyout(evt.clientX, evt.clientY)) {
          aimSwitchTimer = window.setTimeout(function () {
            aimSwitchTimer = null;
            if (!pinnedBookId) showChaptersFlyout(bId, row);
          }, 240);
          return;
        }
        showChaptersFlyout(bId, row);
      });

      row.addEventListener('mousemove', function () {
        if (row.classList.contains('filter-dim')) return;
        if (pickerAwaitMouseMove || pinnedBookId || flyoutBookId === bId) return;
        showChaptersFlyout(bId, row);
      });

      row.addEventListener('mouseleave', function () {
        scheduleFlyoutHide();
      });

      row.addEventListener('click', function (evt) {
        evt.stopPropagation();
        if (row.classList.contains('filter-dim')) return;
        pinnedBookId = bId;
        showChaptersFlyout(bId, row);
      });
    });
  }

  function renderBookPickerTilesSection(containerEl, books, loadedSet, bookNameMap, modLang) {
    containerEl.innerHTML = books.map(function (b) {
      var avail = !!loadedSet[b.id];
      var active = b.id === state.activeBookId;
      var selected = b.id === tilesSelectedBookId;
      var displayName = bookNameMap[b.id] || b.name;
      var shortLabel = getBookShortLabel(b, bookNameMap, modLang);
      var cls = 'book-picker-tile' +
        (avail ? '' : ' unavailable') +
        (active ? ' active' : '') +
        (selected ? ' selected' : '');
      var titleText = avail ? displayName : t('picker.missingBook', { name: b.name });
      return '<button type="button" class="' + cls + '" data-book-id="' + b.id + '" data-book-name="' + escapeHtml(displayName) + '" data-book-short="' + escapeHtml(shortLabel) + '" title="' + escapeHtml(titleText) + '">' +
        escapeHtml(shortLabel) +
        '</button>';
    }).join('');

    containerEl.querySelectorAll('.book-picker-tile').forEach(function (tile) {
      var bId = tile.getAttribute('data-book-id');
      if (!loadedSet[bId]) {
        tile.addEventListener('click', function (evt) {
          evt.stopPropagation();
          showToast(t('toast.missingBookInModule'));
        });
        return;
      }

      tile.addEventListener('click', function (evt) {
        evt.stopPropagation();
        if (tile.classList.contains('filter-dim')) return;
        showInlineChapters(bId);
      });
    });
  }

  function applyBookPickerFilter() {
    if (!el.bookPickerModal) return;
    var q = String(bookPickerFilter || '').trim();

    if (el.bookPickerFilterPill && el.bookPickerFilterText) {
      el.bookPickerFilterText.textContent = bookPickerFilter;
      el.bookPickerFilterPill.classList.toggle('hidden', !q);
    }
    if (el.bookPickerFilterHint) {
      el.bookPickerFilterHint.classList.toggle('hidden', !!q);
    }

    var itemSelector = bookPickerView === 'tiles' ? '.book-picker-tile' : '.book-picker-row';
    var items = el.bookPickerModal.querySelectorAll(itemSelector);

    if (!q) {
      items.forEach(function (node) {
        node.classList.remove('filter-dim', 'filter-match', 'filter-first');
      });
      return;
    }

    var qLower = q.toLowerCase();
    var qFixed = Parser.fixKeyboardLayout(q).toLowerCase();
    var matchIds = {};

    items.forEach(function (node) {
      var bId = node.getAttribute('data-book-id');
      var bName = String(node.getAttribute('data-book-name') || '').toLowerCase();
      var bShort = String(node.getAttribute('data-book-short') || '').toLowerCase();
      if (bName.indexOf(qLower) !== -1 || bShort.indexOf(qLower) !== -1 ||
          (qFixed && (bName.indexOf(qFixed) !== -1 || bShort.indexOf(qFixed) !== -1))) {
        matchIds[bId] = true;
      }
    });

    if (Object.keys(matchIds).length === 0) {
      var suggested = Parser.suggestBooks(q, BOOKS_META, 8);
      suggested.forEach(function (sm) {
        if (sm && sm.book && sm.book.id) {
          matchIds[sm.book.id] = true;
        }
      });
    }

    var firstAssigned = false;
    var firstMatchEl = null;
    items.forEach(function (node) {
      var bId = node.getAttribute('data-book-id');
      var isMatch = !!matchIds[bId];
      var isAvail = !node.classList.contains('unavailable');
      node.classList.toggle('filter-dim', !isMatch);
      node.classList.toggle('filter-match', isMatch);
      var isFirst = isMatch && isAvail && !firstAssigned;
      if (isFirst) {
        firstAssigned = true;
        firstMatchEl = node;
      }
      node.classList.toggle('filter-first', isFirst);
    });

    if (bookPickerView === 'list') {
      if (flyoutBookId && !matchIds[flyoutBookId]) {
        pinnedBookId = null;
        hideChaptersFlyout();
      }
    } else if (bookPickerView === 'tiles') {
      if (tilesSelectedBookId && !matchIds[tilesSelectedBookId] && firstMatchEl) {
        showInlineChapters(firstMatchEl.getAttribute('data-book-id'));
      }
    }
  }

  function openBookPicker() {
    closeModuleDropdown();
    hideContextMenu();
    hideRefDropdown();
    hideTextDropdown();
    mouseHistory = [];
    bookPickerFilter = '';

    var mod = getActiveModule();
    var modLang = (mod && mod.language) || 'uk';
    var loadedSet = {};
    var bookNameMap = {};
    if (mod && Array.isArray(mod.books)) {
      mod.books.forEach(function (b) {
        if (b.chapters && Object.keys(b.chapters).length > 0) {
          var key = String(b.id).toUpperCase();
          var meta = getBookById(key);
          loadedSet[key] = true;
          bookNameMap[key] = getCleanBookDisplayName(meta, b.name, modLang);
        }
      });
    }

    var otBooks = BOOKS_META.filter(function (b) { return b.testament === 'OT'; });
    var ntBooks = BOOKS_META.filter(function (b) { return b.testament === 'NT'; });
    var canonIds = Object.create(null);
    BOOKS_META.forEach(function (b) { canonIds[b.id] = true; });
    var dcBooks = [];
    if (mod && Array.isArray(mod.books)) {
      mod.books.forEach(function (b) {
        var key = String(b.id || '').toUpperCase();
        if (!loadedSet[key] || canonIds[key]) return;
        var meta = getBookById(key);
        if (meta) {
          dcBooks.push(meta);
        } else {
          dcBooks.push({
            id: key,
            name: b.name || key,
            shortName: String(b.name || key).slice(0, 6),
            testament: 'DC'
          });
        }
      });
    }

    if (el.bookPickerModal) {
      el.bookPickerModal.setAttribute('data-picker-view', bookPickerView);
    }

    if (bookPickerView === 'tiles') {
      renderBookPickerTilesSection(el.otBooksGrid, otBooks, loadedSet, bookNameMap, modLang);
      renderBookPickerTilesSection(el.ntBooksGrid, ntBooks, loadedSet, bookNameMap, modLang);
      if (el.dcBooksSection && el.dcBooksGrid) {
        if (dcBooks.length > 0) {
          el.dcBooksSection.classList.remove('hidden');
          renderBookPickerTilesSection(el.dcBooksGrid, dcBooks, loadedSet, bookNameMap, modLang);
        } else {
          el.dcBooksSection.classList.add('hidden');
          el.dcBooksGrid.innerHTML = '';
        }
      }
      var activeBookKey = String(state.activeBookId || '').toUpperCase();
      if (loadedSet[activeBookKey]) {
        showInlineChapters(activeBookKey);
      } else {
        hideInlineChapters();
      }
    } else {
      hideInlineChapters();
      renderBookPickerListSection(el.otBooksGrid, otBooks, loadedSet, bookNameMap);
      renderBookPickerListSection(el.ntBooksGrid, ntBooks, loadedSet, bookNameMap);
      if (el.dcBooksSection && el.dcBooksGrid) {
        if (dcBooks.length > 0) {
          el.dcBooksSection.classList.remove('hidden');
          renderBookPickerListSection(el.dcBooksGrid, dcBooks, loadedSet, bookNameMap);
        } else {
          el.dcBooksSection.classList.add('hidden');
          el.dcBooksGrid.innerHTML = '';
        }
      }
    }

    applyBookPickerFilter();

    pinnedBookId = null;
    flyoutBookId = null;
    pickerAwaitMouseMove = true;
    pickerOpenPoint = null;
    el.chaptersFlyout.classList.add('hidden');
    el.chaptersFlyout.innerHTML = '';

    bookPickerOpen = true;
    el.bookPickerOverlay.classList.remove('hidden');
    el.openBookPickerBtn.setAttribute('aria-expanded', 'true');
  }

  function closeBookPicker() {
    clearFlyoutHideTimer();
    bookPickerOpen = false;
    bookPickerFilter = '';
    pickerAwaitMouseMove = false;
    pickerOpenPoint = null;
    pinnedBookId = null;
    flyoutBookId = null;
    mouseHistory = [];
    hideInlineChapters();
    el.chaptersFlyout.classList.add('hidden');
    el.chaptersFlyout.innerHTML = '';
    el.bookPickerOverlay.classList.add('hidden');
    el.openBookPickerBtn.setAttribute('aria-expanded', 'false');
  }

  function isVerseInSlide(slide, bookId, ch, vNum) {
    if (!slide || slide.bookId !== bookId || slide.chapter !== ch) return false;
    if (Array.isArray(slide.verses) && slide.verses.length > 0) {
      return slide.verses.some(function (v) { return Number(v.verse) === vNum; });
    }
    return vNum >= slide.verseStart && vNum <= slide.verseEnd;
  }

  function updateVersesSelection(scrollToSelected) {
    var mod = getActiveModule();
    var modBook = Parser.findBookInModule(mod, state.activeBookId);
    if (!modBook || !modBook.chapters || !modBook.chapters[String(state.activeChapter)]) return;

    var chObj = modBook.chapters[String(state.activeChapter)];
    var vCount = Object.keys(chObj).length;
    var prevInCur = !!(state.preview && state.preview.bookId === modBook.id && state.preview.chapter === state.activeChapter);
    var prevNums = prevInCur ? getSlideVerseNumbers(state.preview) : [];

    if (el.versesMetaBadge) {
      if (prevNums.length > 1) {
        el.versesMetaBadge.textContent = t('nav.selectedRange', { list: formatVerseNumbersList(prevNums) });
        el.versesMetaBadge.classList.add('has-range');
      } else {
        el.versesMetaBadge.textContent = t('nav.versesCount', { n: vCount });
        el.versesMetaBadge.classList.remove('has-range');
      }
    }

    el.versesList.querySelectorAll('.verse-row').forEach(function (row) {
      var vNum = parseInt(row.getAttribute('data-verse'), 10);
      var inPrev = isVerseInSlide(state.preview, modBook.id, state.activeChapter, vNum);
      var inLive = isLiveVisible() && isVerseInSlide(state.live, modBook.id, state.activeChapter, vNum);
      row.classList.toggle('selected-preview', inPrev);
      row.classList.toggle('selected-live', inLive);
      var numEl = row.querySelector('.verse-num');
      if (numEl) {
        numEl.innerHTML = (inLive ? '<span class="verse-live-dot" title="' + escapeHtml(t('history.inLive')) + '"></span>' : '') + vNum;
      }
      var pinBtn = row.querySelector('.verse-add-btn');
      if (pinBtn) {
        var isPinnedHere = state.pinned.some(function (p) {
          return p.bookId === modBook.id && p.chapter === state.activeChapter &&
            getSlideVerseNumbers(p).length === 1 && p.verseStart === vNum;
        });
        pinBtn.classList.toggle('is-pinned', isPinnedHere);
        pinBtn.innerHTML = getPinSvgHtml(isPinnedHere);
        pinBtn.title = isPinnedHere ? t('history.unpinTitle') : t('history.pinTitle', { n: MAX_PINNED });
      }
    });

    if (scrollToSelected) {
      var targetRow = el.versesList.querySelector('.verse-row.selected-preview') ||
        el.versesList.querySelector('.verse-row.selected-live');
      if (targetRow && el.versesList) {
        var listRect = el.versesList.getBoundingClientRect();
        var rowRect = targetRow.getBoundingClientRect();
        var pad = 8;
        var isAbove = rowRect.top < listRect.top + pad;
        var isBelow = rowRect.bottom > listRect.bottom - pad;
        if (isAbove || isBelow) {
          if (scrollToSelected === 'nearest') {
            var zoom = Number(state.uiZoom) || 1;
            if (isAbove) {
              el.versesList.scrollTop -= Math.ceil((listRect.top + pad - rowRect.top) / zoom);
            } else {
              el.versesList.scrollTop += Math.ceil((rowRect.bottom - (listRect.bottom - pad)) / zoom);
            }
          } else if (typeof targetRow.scrollIntoView === 'function') {
            targetRow.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }
      }
    }
  }

  function renderVersesList(scrollToSelected, forceRebuild) {
    var mod = getActiveModule();
    var modBook = Parser.findBookInModule(mod, state.activeBookId);
    if (!modBook || !modBook.chapters || !modBook.chapters[String(state.activeChapter)]) {
      renderedVersesKey = '';
      el.versesList.innerHTML = '<div class="empty-state">' + escapeHtml(t('nav.noVerses')) + '</div>';
      return;
    }

    var key = state.activeModuleId + '|' + modBook.id + '|' + state.activeChapter;
    if (!forceRebuild && key === renderedVersesKey && el.versesList.querySelector('.verse-row')) {
      updateVersesSelection(scrollToSelected);
      return;
    }

    var chObj = modBook.chapters[String(state.activeChapter)];
    var vNums = Object.keys(chObj).map(Number).sort(function (a, b) { return a - b; });

    el.versesList.innerHTML = vNums.map(function (vNum) {
      return '<div class="verse-row" data-verse="' + vNum + '">' +
        '<div class="verse-num">' + vNum + '</div>' +
        '<div class="verse-body">' + escapeHtml(chObj[String(vNum)]) + '</div>' +
        '<button type="button" class="verse-add-btn" title="' + escapeHtml(t('history.pinTitle', { n: MAX_PINNED })) + '">' + getPinSvgHtml(false) + '</button>' +
        '</div>';
    }).join('');

    renderedVersesKey = key;

    el.versesList.querySelectorAll('.verse-row').forEach(function (row) {
      var vNum = parseInt(row.getAttribute('data-verse'), 10);
      var addBtn = row.querySelector('.verse-add-btn');

      addBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        var s = buildSlide(modBook.id, modBook.name, state.activeChapter, [{ verse: vNum, text: chObj[String(vNum)] }]);
        togglePinSlide(s);
      });

      row.addEventListener('click', function (evt) {
        var verses = [];
        var maxSel = isDualActive() ? MAX_DUAL_SELECTED_VERSES : MAX_SELECTED_VERSES;
        var limitToastKey = isDualActive() ? 'toast.dualRangeLimit' : 'toast.verseSelectLimit';
        if (evt.shiftKey && state.rangeAnchorVerse !== null) {
          var a = Math.min(state.rangeAnchorVerse, vNum);
          var b = Math.max(state.rangeAnchorVerse, vNum);
          var rangeNums = vNums.filter(function (vn) { return vn >= a && vn <= b; });
          if (rangeNums.length > maxSel) {
            rangeNums = (vNum >= state.rangeAnchorVerse)
              ? rangeNums.slice(0, maxSel)
              : rangeNums.slice(rangeNums.length - maxSel);
            showToast(t(limitToastKey, { n: maxSel }), 'error');
          }
          rangeNums.forEach(function (vn) {
            verses.push({ verse: vn, text: chObj[String(vn)] });
          });
        } else if (evt.ctrlKey || evt.metaKey) {
          var prevCur = (state.preview && state.preview.bookId === modBook.id && state.preview.chapter === state.activeChapter)
            ? getSlideVerseNumbers(state.preview)
            : [];
          var existingIdx = prevCur.indexOf(vNum);
          var nextNums = prevCur.slice();
          if (existingIdx !== -1) {
            if (nextNums.length > 1) {
              nextNums.splice(existingIdx, 1);
            }
          } else {
            if (nextNums.length >= maxSel) {
              showToast(t(limitToastKey, { n: maxSel }), 'error');
              return;
            }
            nextNums.push(vNum);
          }
          nextNums.sort(function (x, y) { return x - y; });
          state.rangeAnchorVerse = vNum;
          nextNums.forEach(function (vn) {
            if (chObj[String(vn)] !== undefined) {
              verses.push({ verse: vn, text: chObj[String(vn)] });
            }
          });
        } else {
          state.rangeAnchorVerse = vNum;
          verses.push({ verse: vNum, text: chObj[String(vNum)] });
        }
        var slide = buildSlide(modBook.id, modBook.name, state.activeChapter, verses);
        setPreview(slide, false);
      });

      row.addEventListener('dblclick', function () {
        var slide = buildSlide(modBook.id, modBook.name, state.activeChapter, [{ verse: vNum, text: chObj[String(vNum)] }]);
        if (isLiveVisible() && isSameRenderedSlide(slide, state.live)) {
          toggleClear();
          return;
        }
        setPreview(slide, false);
        sendToLive(slide, true);
      });
    });

    updateVersesSelection(scrollToSelected);
  }

  // REFERENCE SEARCH BOX (Ctrl+K)
  function hideRefDropdown() {
    el.refSearchDropdown.classList.add('hidden');
    refItems = [];
    refActiveIndex = 0;
  }

  function applyRefChoice(choice) {
    if (!choice) return;
    if (choice.kind === 'book') {
      el.refSearchInput.value = choice.bookName + ' ';
      updateSearchClearButtons();
      el.refSearchInput.focus();
      renderRefSearchResults(el.refSearchInput.value);
      return;
    }
    if (choice.kind === 'verse' && choice.slide) {
      setPreview(choice.slide, true);
      hideRefDropdown();
      el.refSearchInput.value = choice.slide.reference || el.refSearchInput.value;
      updateSearchClearButtons();
      try {
        var len = el.refSearchInput.value.length;
        el.refSearchInput.setSelectionRange(len, len);
      } catch (e) {}
      el.refSearchInput.blur();
    }
  }

  function formatUnavailableHint(item) {
    if (item.reason === 'book_missing') {
      return t('search.bookMissing', { book: item.bookName });
    }
    if (item.reason === 'chapter_missing') {
      var chs = item.availableChapters || [];
      if (chs.length > 0) {
        return t('search.chapterMissingRange', { book: item.bookName, ch: item.chapter, a: chs[0], b: chs[chs.length - 1] });
      }
      return t('search.chapterMissing', { book: item.bookName, ch: item.chapter });
    }
    var vs = item.availableVerses || [];
    if (vs.length > 0) {
      return t('search.verseMissingRange', { book: item.bookName, ch: item.chapter, a: vs[0], b: vs[vs.length - 1] });
    }
    return t('search.verseMissing', { book: item.bookName, ch: item.chapter });
  }

  function renderRefSearchResults(query) {
    var trimmed = String(query || '').trim();
    if (!trimmed) {
      hideRefDropdown();
      return;
    }

    var mod = getActiveModule();
    var res = Parser.searchReference(trimmed, mod, BOOKS_META, 8);
    refItems = [];
    refActiveIndex = 0;

    var html = '';
    if (res.layoutFixed) {
      html += '<div class="omni-layout-banner">' + escapeHtml(t('search.layoutFixed')) + ' <strong>' + escapeHtml(res.correctedQuery) + '</strong></div>';
    } else if (res.transliterated) {
      html += '<div class="omni-layout-banner">' + escapeHtml(t('search.translit')) + ' <strong>' + escapeHtml(res.correctedQuery) + '</strong></div>';
    }

    if (!res.items || res.items.length === 0) {
      html += '<div class="omni-empty">' + escapeHtml(t('search.emptyRef', { q: trimmed })) + '</div>';
    } else {
      var hasSelectable = false;
      var hasAvailableVerse = res.items.some(function (it) { return it.kind === 'verse'; });
      res.items.forEach(function (item) {
        if (item.kind === 'book') {
          var bIdx = refItems.length;
          refItems.push({ kind: 'book', bookId: item.bookId, bookName: item.bookName });
          hasSelectable = true;
          html += '<div class="omni-item' + (bIdx === 0 ? ' active' : '') + '" data-ref-idx="' + bIdx + '">' +
            '<div class="omni-item-head">' +
            '<span class="omni-item-ref">' + escapeHtml(item.bookName) + '</span>' +
            '<span class="omni-item-tag">' + escapeHtml(item.available ? t('search.chaptersCount', { n: item.chapterCount }) : t('search.notInModule')) + '</span>' +
            '</div>' +
            '<div class="omni-item-book-meta">' + escapeHtml(t('search.bookSelectHint')) + '</div>' +
            '</div>';
        } else if (item.kind === 'verse') {
          var vIdx = refItems.length;
          var slide = buildSlide(item.bookId, item.bookName, item.chapter, item.verses);
          refItems.push({ kind: 'verse', slide: slide });
          hasSelectable = true;
          html += '<div class="omni-item' + (vIdx === 0 ? ' active' : '') + '" data-ref-idx="' + vIdx + '">' +
            '<div class="omni-item-head">' +
            '<span class="omni-item-ref">' + escapeHtml(slide.reference) + '</span>' +
            '<span class="omni-item-tag">' + escapeHtml(t('search.tagRef')) + '</span>' +
            '</div>' +
            '<div class="omni-item-text">' + escapeHtml(slide.text) + '</div>' +
            '</div>';
        } else if (!hasAvailableVerse) {
          html += '<div class="omni-item omni-item-disabled">' +
            '<div class="omni-item-warn">' + escapeHtml(formatUnavailableHint(item)) + '</div>' +
            '</div>';
        }
      });

      if (hasSelectable) {
        var onlyBooks = refItems.every(function (it) { return it.kind === 'book'; });
        html += onlyBooks
          ? '<div class="omni-hint-footer"><span>' + escapeHtml(t('search.footerBooks')) + '</span><span>' + escapeHtml(t('search.footerNav')) + '</span></div>'
          : '<div class="omni-hint-footer"><span>' + escapeHtml(t('search.footerVerses')) + '</span><span>' + escapeHtml(t('search.footerNav')) + '</span></div>';
      }
    }

    el.refSearchDropdown.innerHTML = html;
    el.refSearchDropdown.classList.remove('hidden');

    el.refSearchDropdown.querySelectorAll('.omni-item[data-ref-idx]').forEach(function (itemEl) {
      itemEl.addEventListener('mousedown', function (evt) {
        evt.preventDefault();
        var idx = parseInt(itemEl.getAttribute('data-ref-idx'), 10);
        applyRefChoice(refItems[idx]);
      });
    });
  }

  function updateRefActiveClass() {
    var nodes = el.refSearchDropdown.querySelectorAll('.omni-item[data-ref-idx]');
    nodes.forEach(function (node, i) {
      node.classList.toggle('active', i === refActiveIndex);
      if (i === refActiveIndex) node.scrollIntoView({ block: 'nearest' });
    });
  }

  function updateSearchClearButtons() {
    if (el.refSearchClearBtn) {
      el.refSearchClearBtn.classList.toggle('hidden', !el.refSearchInput.value);
    }
    if (el.textSearchClearBtn) {
      el.textSearchClearBtn.classList.toggle('hidden', !el.textSearchInput.value);
    }
  }

  function autoFormatRefColon(val) {
    return String(val || '').replace(
      /^((?:[1-4](?:\s*-?\s*[ея])?\s*)?[^\d:]+?\s+\d+)\s+(\d+(?:\s*[-–—]\s*\d*)?)$/,
      '$1:$2'
    );
  }

  el.refSearchInput.addEventListener('input', function (evt) {
    if (!evt || !evt.inputType || evt.inputType.indexOf('delete') !== 0) {
      var formatted = autoFormatRefColon(el.refSearchInput.value);
      if (formatted !== el.refSearchInput.value) {
        var pos = el.refSearchInput.selectionStart;
        el.refSearchInput.value = formatted;
        if (pos !== null) {
          try { el.refSearchInput.setSelectionRange(pos, pos); } catch (e) {}
        }
      }
    }
    updateSearchClearButtons();
    if (refDebounceTimer) window.clearTimeout(refDebounceTimer);
    var val = el.refSearchInput.value;
    refDebounceTimer = window.setTimeout(function () {
      renderRefSearchResults(val);
    }, 70);
  });

  if (el.refSearchClearBtn) {
    el.refSearchClearBtn.addEventListener('mousedown', function (evt) {
      evt.preventDefault();
      el.refSearchInput.value = '';
      updateSearchClearButtons();
      hideRefDropdown();
      el.refSearchInput.focus();
    });
  }

  el.refSearchInput.addEventListener('focus', function () {
    hideTextDropdown();
    refSearchJustFocused = true;
    if (el.refSearchInput.value.trim()) {
      el.refSearchInput.select();
      renderRefSearchResults(el.refSearchInput.value);
    }
  });

  el.refSearchInput.addEventListener('mouseup', function (evt) {
    if (refSearchJustFocused) {
      refSearchJustFocused = false;
      if (el.refSearchInput.value.trim()) {
        evt.preventDefault();
      }
    }
  });

  el.refSearchInput.addEventListener('blur', function () {
    try {
      var len = el.refSearchInput.value.length;
      el.refSearchInput.setSelectionRange(len, len);
    } catch (e) {}
    window.setTimeout(hideRefDropdown, 150);
  });

  el.refSearchInput.addEventListener('keydown', function (evt) {
    if (evt.key === 'Escape') {
      evt.preventDefault();
      hideRefDropdown();
      el.refSearchInput.blur();
      return;
    }
    if (evt.key === 'ArrowDown' && refItems.length > 0) {
      evt.preventDefault();
      refActiveIndex = (refActiveIndex + 1) % refItems.length;
      updateRefActiveClass();
      return;
    }
    if (evt.key === 'ArrowUp' && refItems.length > 0) {
      evt.preventDefault();
      refActiveIndex = (refActiveIndex - 1 + refItems.length) % refItems.length;
      updateRefActiveClass();
      return;
    }
    if (evt.key === 'Tab' && refItems.length > 0) {
      evt.preventDefault();
      applyRefChoice(refItems[refActiveIndex]);
      return;
    }
    if (evt.key === 'Enter' && refItems.length > 0) {
      evt.preventDefault();
      applyRefChoice(refItems[refActiveIndex]);
    }
  });

  // FULL-TEXT SEARCH BOX (Ctrl+F)
  var textSearchScope = 'all';

  function hideTextDropdown() {
    el.textSearchDropdown.classList.add('hidden');
    textItems = [];
    textActiveIndex = 0;
  }

  function buildScopeHeaderHtml(totalCount) {
    var scopes = [
      { id: 'all', label: t('search.scopeAll') },
      { id: 'OT', label: t('search.scopeOT') },
      { id: 'NT', label: t('search.scopeNT') }
    ];
    var chips = scopes.map(function (sc) {
      var act = textSearchScope === sc.id ? ' is-active' : '';
      return '<button type="button" class="omni-scope-chip' + act + '" data-scope="' + sc.id + '">' + escapeHtml(sc.label) + '</button>';
    }).join('');
    var countHtml = totalCount > 0
      ? '<span class="omni-count-badge">' + escapeHtml(t('search.foundCount', { n: totalCount })) + '</span>'
      : '';
    return '<div class="omni-options-bar"><div class="omni-scope-chips">' + chips + '</div>' + countHtml + '</div>';
  }

  function bindTextDropdownControls() {
    el.textSearchDropdown.querySelectorAll('.omni-scope-chip[data-scope]').forEach(function (btn) {
      btn.addEventListener('mousedown', function (evt) {
        evt.preventDefault();
        var nextScope = btn.getAttribute('data-scope') || 'all';
        if (nextScope === textSearchScope) return;
        textSearchScope = nextScope;
        renderTextSearchResults(el.textSearchInput.value);
      });
    });

    var resetScopeBtn = el.textSearchDropdown.querySelector('[data-reset-scope]');
    if (resetScopeBtn) {
      resetScopeBtn.addEventListener('mousedown', function (evt) {
        evt.preventDefault();
        textSearchScope = 'all';
        renderTextSearchResults(el.textSearchInput.value);
      });
    }

    el.textSearchDropdown.querySelectorAll('.omni-item[data-text-idx]').forEach(function (itemEl) {
      itemEl.addEventListener('mousedown', function (evt) {
        evt.preventDefault();
        var idx = parseInt(itemEl.getAttribute('data-text-idx'), 10);
        var chosen = textItems[idx];
        if (!chosen) return;
        setPreview(chosen, true);
        hideTextDropdown();
        updateSearchClearButtons();
        el.textSearchInput.blur();
      });
    });
  }

  function renderTextSearchResults(query) {
    var trimmed = String(query || '').trim();
    if (!trimmed) {
      hideTextDropdown();
      return;
    }

    var mod = getActiveModule();
    var res = Parser.searchText(trimmed, mod, BOOKS_META, 25, {
      stemming: true,
      fuzzy: true,
      scope: textSearchScope
    });
    textItems = [];
    textActiveIndex = 0;

    var html = buildScopeHeaderHtml(res.totalCount || res.results.length);
    if (res.layoutFixed) {
      html += '<div class="omni-layout-banner">' + escapeHtml(t('search.layoutFixed')) + ' <strong>' + escapeHtml(res.correctedQuery) + '</strong></div>';
    }

    if (res.results.length > 0) {
      res.results.forEach(function (item, idx) {
        var s = buildSlide(item.bookId, item.bookName, item.chapter, item.verses);
        textItems.push(s);
        var tagLabel = item.matchType === 'exact'
          ? t('search.tagExact')
          : (item.matchType === 'words' ? t('search.tagWords') : (item.matchType === 'forms' ? t('search.tagForms') : t('search.tagFuzzy')));
        html += '<div class="omni-item' + (idx === 0 ? ' active' : '') + '" data-text-idx="' + idx + '">' +
          '<div class="omni-item-head">' +
          '<span class="omni-item-ref">' + escapeHtml(s.reference) + '</span>' +
          '<span class="omni-item-tag">' + escapeHtml(tagLabel) + '</span>' +
          '</div>' +
          '<div class="omni-item-text">' + highlightText(s.text, res.correctedQuery || trimmed, !!res.fuzzyMatched) + '</div>' +
          '</div>';
      });
      html += '<div class="omni-hint-footer"><span>' + escapeHtml(t('search.footerVerses')) + '</span><span>' + escapeHtml(t('search.footerNav')) + '</span></div>';
      el.textSearchDropdown.innerHTML = html;
      el.textSearchDropdown.classList.remove('hidden');
      bindTextDropdownControls();
      return;
    }

    if (textSearchScope !== 'all' && mod) {
      var allRes = Parser.searchText(trimmed, mod, BOOKS_META, 1, {
        stemming: true,
        fuzzy: true,
        scope: 'all'
      });
      if (allRes.totalCount > 0) {
        var scopeLabel = textSearchScope === 'OT' ? t('search.scopeOT') : t('search.scopeNT');
        html += '<div class="omni-scope-fallback">' +
          '<span>' + escapeHtml(t('search.scopeFallback', { scope: scopeLabel, n: allRes.totalCount })) + '</span>' +
          '<button type="button" class="omni-inline-action" data-reset-scope>' + escapeHtml(t('search.scopeShowAll')) + '</button>' +
          '</div>';
      }
    }

    html += '<div class="omni-empty">' + escapeHtml(t('search.emptyText', { q: trimmed })) + '</div>';
    el.textSearchDropdown.innerHTML = html;
    el.textSearchDropdown.classList.remove('hidden');
    bindTextDropdownControls();
  }

  function updateTextActiveClass() {
    var nodes = el.textSearchDropdown.querySelectorAll('.omni-item[data-text-idx]');
    nodes.forEach(function (node, i) {
      node.classList.toggle('active', i === textActiveIndex);
      if (i === textActiveIndex) node.scrollIntoView({ block: 'nearest' });
    });
  }

  el.textSearchInput.addEventListener('input', function () {
    updateSearchClearButtons();
    if (textDebounceTimer) window.clearTimeout(textDebounceTimer);
    var val = el.textSearchInput.value;
    textDebounceTimer = window.setTimeout(function () {
      renderTextSearchResults(val);
    }, 90);
  });

  if (el.textSearchClearBtn) {
    el.textSearchClearBtn.addEventListener('mousedown', function (evt) {
      evt.preventDefault();
      textSearchScope = 'all';
      el.textSearchInput.value = '';
      updateSearchClearButtons();
      hideTextDropdown();
      el.textSearchInput.focus();
    });
  }

  el.textSearchInput.addEventListener('focus', function () {
    hideRefDropdown();
    textSearchJustFocused = true;
    if (el.textSearchInput.value.trim()) {
      el.textSearchInput.select();
      renderTextSearchResults(el.textSearchInput.value);
    }
  });

  el.textSearchInput.addEventListener('mouseup', function (evt) {
    if (textSearchJustFocused) {
      textSearchJustFocused = false;
      if (el.textSearchInput.value.trim()) {
        evt.preventDefault();
      }
    }
  });

  el.textSearchInput.addEventListener('blur', function () {
    window.setTimeout(hideTextDropdown, 150);
  });

  el.textSearchInput.addEventListener('keydown', function (evt) {
    if (evt.key === 'Escape') {
      evt.preventDefault();
      hideTextDropdown();
      el.textSearchInput.blur();
      return;
    }
    if (evt.key === 'ArrowDown' && textItems.length > 0) {
      evt.preventDefault();
      textActiveIndex = (textActiveIndex + 1) % textItems.length;
      updateTextActiveClass();
      return;
    }
    if (evt.key === 'ArrowUp' && textItems.length > 0) {
      evt.preventDefault();
      textActiveIndex = (textActiveIndex - 1 + textItems.length) % textItems.length;
      updateTextActiveClass();
      return;
    }
    if (evt.key === 'Tab' && textItems.length > 0) {
      evt.preventDefault();
      var chosenPrev = textItems[textActiveIndex];
      setPreview(chosenPrev, true);
      hideTextDropdown();
      el.textSearchInput.blur();
      return;
    }
    if (evt.key === 'Enter' && textItems.length > 0) {
      evt.preventDefault();
      var chosenLive = textItems[textActiveIndex];
      setPreview(chosenLive, true);
      hideTextDropdown();
      updateSearchClearButtons();
      el.textSearchInput.blur();
    }
  });

  // CUSTOM CONTEXT MENU
  function hideContextMenu() {
    el.contextMenu.classList.add('hidden');
    el.contextMenu.innerHTML = '';
  }

  function showContextMenu(x, y, items) {
    var html = items.map(function (it, idx) {
      if (it.separator) return '<div class="context-menu-sep"></div>';
      var cls = 'context-menu-item' +
        (it.danger ? ' danger' : '') +
        (it.disabled ? ' disabled' : '');
      return '<button type="button" class="' + cls + '" data-ctx-idx="' + idx + '">' +
        '<span class="context-menu-icon" aria-hidden="true">' + (it.iconHtml ? it.iconHtml : escapeHtml(it.icon || '')) + '</span>' +
        '<span>' + escapeHtml(it.label) + '</span>' +
        '</button>';
    }).join('');

    el.contextMenu.innerHTML = html;
    el.contextMenu.classList.remove('hidden');

    var z = Number(state.uiZoom) || 1;
    var mw = el.contextMenu.offsetWidth || 200;
    var mh = el.contextMenu.offsetHeight || 120;
    var pad = 8;
    var left = Math.min(Math.max(pad, x / z), (window.innerWidth / z) - mw - pad);
    var top = Math.min(Math.max(pad, y / z), (window.innerHeight / z) - mh - pad);
    el.contextMenu.style.left = Math.round(left) + 'px';
    el.contextMenu.style.top = Math.round(top) + 'px';

    el.contextMenu.querySelectorAll('.context-menu-item').forEach(function (btn) {
      btn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        var idx = parseInt(btn.getAttribute('data-ctx-idx'), 10);
        var item = items[idx];
        hideContextMenu();
        if (item && !item.disabled && typeof item.action === 'function') {
          item.action();
        }
      });
    });
  }

  function buildVerseContextMenuItems(slide, opts) {
    var o = opts || {};
    var pinTarget = o.pinSlide || slide;
    var pinnedNow = isSlidePinned(pinTarget);
    var menuItems = [
      {
        iconHtml: getUiIconSvg('play'),
        label: t('ctx.toLive'),
        action: function () {
          if (o.fromHistory) {
            var resolved = resolveSlideInActiveModule(slide);
            setPreview(resolved, true, { fromHistory: true });
            sendToLive(resolved, true, { skipHistoryReorder: true });
          } else {
            setPreview(slide, false);
            sendToLive(slide, true);
          }
        }
      },
      { separator: true }
    ];
    if (pinnedNow || !isRangeSlide(pinTarget)) {
      menuItems.push({
        iconHtml: getPinSvgHtml(pinnedNow),
        label: pinnedNow ? t('ctx.unpin') : t('ctx.pin'),
        action: function () { togglePinSlide(pinTarget); }
      });
    }
    menuItems.push({
      iconHtml: getUiIconSvg('copy'),
      label: t('ctx.copy'),
      action: function () { copySlideText(slide); }
    });
    if (o.canRemove) {
      menuItems.push({
        iconHtml: getUiIconSvg('x'),
        label: t('ctx.remove'),
        danger: true,
        action: function () {
          state.history = state.history.filter(function (h) { return !isSameSlide(h, slide); });
          persistState();
          renderHistory();
        }
      });
    }
    return menuItems;
  }

  document.addEventListener('contextmenu', function (evt) {
    var target = evt.target;
    if (target && target.closest && target.closest('input, textarea, [contenteditable="true"]')) {
      hideContextMenu();
      return;
    }
    evt.preventDefault();
    var savedRow = (target && target.closest) ? target.closest('.saved-item') : null;
    if (savedRow && el.historyList.contains(savedRow)) {
      var idx = parseInt(savedRow.getAttribute('data-idx'), 10);
      if (isNaN(idx)) {
        hideContextMenu();
        return;
      }
      var group = savedRow.getAttribute('data-group');
      var hSlide = null;
      if (group === 'pinned') {
        hSlide = state.pinned[idx] || null;
      } else {
        var unpinned = state.history.filter(function (h) { return !isSlidePinned(h); });
        hSlide = unpinned[idx] || null;
      }
      if (!hSlide) {
        hideContextMenu();
        return;
      }
      showContextMenu(evt.clientX, evt.clientY, buildVerseContextMenuItems(hSlide, {
        fromHistory: true,
        canRemove: group !== 'pinned'
      }));
      return;
    }

    var verseRow = (target && target.closest) ? target.closest('.verse-row') : null;
    if (verseRow && el.versesList && el.versesList.contains(verseRow)) {
      var vNum = parseInt(verseRow.getAttribute('data-verse'), 10);
      var mod = getActiveModule();
      var modBook = mod ? Parser.findBookInModule(mod, state.activeBookId) : null;
      var chObj = modBook && modBook.chapters ? modBook.chapters[String(state.activeChapter)] : null;
      if (isNaN(vNum) || !modBook || !chObj || !chObj[String(vNum)]) {
        hideContextMenu();
        return;
      }
      var singleSlide = buildSlide(modBook.id, modBook.name, state.activeChapter, [{ verse: vNum, text: chObj[String(vNum)] }]);
      var vSlide = singleSlide;
      var prev = state.preview;
      if (prev && prev.bookId === modBook.id && prev.chapter === state.activeChapter &&
          getSlideVerseNumbers(prev).length > 1 && isVerseInSlide(prev, modBook.id, state.activeChapter, vNum)) {
        vSlide = prev;
      }
      showContextMenu(evt.clientX, evt.clientY, buildVerseContextMenuItems(vSlide, {
        fromHistory: false,
        canRemove: false,
        pinSlide: singleSlide
      }));
      return;
    }

    hideContextMenu();
  });

  function closeQuickOptsMenu() {
    if (el.quickOptsPopover) el.quickOptsPopover.classList.add('hidden');
    if (el.quickOptsBtn) el.quickOptsBtn.setAttribute('aria-expanded', 'false');
  }

  function positionQuickOptsPopover() {
    if (!el.quickOptsBtn || !el.quickOptsPopover) return;
    var z = Number(state.uiZoom) || 1;
    var vw = window.innerWidth / z;
    var vh = window.innerHeight / z;
    var rect = el.quickOptsBtn.getBoundingClientRect();
    var mw = el.quickOptsPopover.offsetWidth || 268;
    var mh = el.quickOptsPopover.offsetHeight || 132;
    var pad = 8;
    var left = Math.min(Math.max(pad, (rect.right / z) - mw), Math.max(pad, vw - mw - pad));
    var top = (rect.bottom / z) + 6;
    if (top + mh + pad > vh) {
      top = (rect.top / z) - mh - 6;
    }
    top = Math.min(Math.max(pad, top), Math.max(pad, vh - mh - pad));
    el.quickOptsPopover.style.left = Math.round(left) + 'px';
    el.quickOptsPopover.style.top = Math.round(top) + 'px';
  }

  if (el.quickOptsBtn && el.quickOptsPopover) {
    el.quickOptsBtn.addEventListener('click', function (evt) {
      evt.stopPropagation();
      var isOpen = !el.quickOptsPopover.classList.contains('hidden');
      if (isOpen) {
        closeQuickOptsMenu();
      } else {
        hideContextMenu();
        closeModuleDropdown();
        renderAppearanceControls();
        el.quickOptsPopover.classList.remove('hidden');
        positionQuickOptsPopover();
        el.quickOptsBtn.setAttribute('aria-expanded', 'true');
      }
    });
    el.quickOptsPopover.addEventListener('click', function (evt) {
      evt.stopPropagation();
    });
  }

  if (el.quickClearToBlackToggle) {
    el.quickClearToBlackToggle.addEventListener('change', function () {
      state.theme.clearToBlack = !!el.quickClearToBlackToggle.checked;
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  if (el.quickShowTranslationToggle) {
    el.quickShowTranslationToggle.addEventListener('change', function () {
      state.theme.showTranslation = !!el.quickShowTranslationToggle.checked;
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  function stepProjectorFontSize(delta) {
    var cur = Number(state.theme.maxFontSize) || 84;
    var next = Math.max(44, Math.min(120, cur + delta));
    if (next === cur) return;
    state.theme.maxFontSize = next;
    persistState();
    renderAppearanceControls();
    renderMonitors();
    pushThemeToProjector();
  }

  if (el.quickFontDecBtn) {
    el.quickFontDecBtn.addEventListener('click', function () { stepProjectorFontSize(-4); });
  }
  if (el.quickFontIncBtn) {
    el.quickFontIncBtn.addEventListener('click', function () { stepProjectorFontSize(4); });
  }

  document.addEventListener('click', function (evt) {
    hideContextMenu();
    if (moduleDropdownOpen && el.modulePicker && !el.modulePicker.contains(evt.target)) {
      closeModuleDropdown();
    }
    if (el.quickOptsPopover && !el.quickOptsPopover.contains(evt.target) && (!el.quickOptsBtn || !el.quickOptsBtn.contains(evt.target))) {
      closeQuickOptsMenu();
    }
  });
  window.addEventListener('resize', closeQuickOptsMenu);

  // HISTORY & PINNED RENDERING
  function isSameSlide(a, b) {
    if (!a || !b || !a.bookId || !b.bookId) return false;
    if (a.bookId !== b.bookId || a.chapter !== b.chapter ||
        a.verseStart !== b.verseStart || a.verseEnd !== b.verseEnd) {
      return false;
    }
    return getSlideVerseNumbers(a).join(',') === getSlideVerseNumbers(b).join(',');
  }

  function isSameRenderedSlide(a, b) {
    if (!isSameSlide(a, b)) return false;
    if (String(a.translation || '') !== String(b.translation || '')) return false;
    var aSec = a.secondary && a.secondary.text ? (a.secondary.translation + '|' + a.secondary.reference) : '';
    var bSec = b.secondary && b.secondary.text ? (b.secondary.translation + '|' + b.secondary.reference) : '';
    return aSec === bSec;
  }

  function buildHistoryRowHtml(item, idx, group, isPinned, canDrag) {
    var cls = 'saved-item' +
      (canDrag ? ' is-draggable' : '') +
      (isPinned ? ' is-pinned' : '') +
      (isSameSlide(item, state.preview) ? ' is-preview' : '') +
      (isLiveVisible() && isSameSlide(item, state.live) ? ' is-live' : '');
    var dragHtml = canDrag
      ? '<span class="saved-item-drag" title="' + escapeHtml(t('history.dragTitle')) + '" aria-hidden="true"><svg class="saved-item-drag-svg" viewBox="0 0 12 18" width="14" height="20" fill="currentColor"><circle cx="3.5" cy="4" r="1.5"/><circle cx="8.5" cy="4" r="1.5"/><circle cx="3.5" cy="9" r="1.5"/><circle cx="8.5" cy="9" r="1.5"/><circle cx="3.5" cy="14" r="1.5"/><circle cx="8.5" cy="14" r="1.5"/></svg></span>'
      : '';
    var pinTitle = isPinned ? t('history.unpinTitle') : t('history.pinTitle', { n: MAX_PINNED });
    var canPinThis = isPinned || !isRangeSlide(item);
    var pinActionHtml = canPinThis
      ? '<button type="button" class="btn-icon act-pin' + (isPinned ? ' is-pinned' : '') + '" title="' + escapeHtml(pinTitle) + '">' + getPinSvgHtml(isPinned) + '</button>'
      : '';
    return '<div class="' + cls + '" data-group="' + group + '" data-idx="' + idx + '">' +
      dragHtml +
      '<div class="saved-item-main">' +
      '<div class="saved-item-ref">' + escapeHtml(item.reference) + '</div>' +
      '<div class="saved-item-text">' + escapeHtml(item.text) + '</div>' +
      '</div>' +
      '<div class="saved-item-actions">' +
      pinActionHtml +
      '</div>' +
      '</div>';
  }

  function renderHistory() {
    var pinned = state.pinned || [];
    var unpinned = (state.history || []).filter(function (h) { return !isSlidePinned(h); });
    el.historyCount.textContent = String(pinned.length + unpinned.length);
    if (el.unpinAllBtn) {
      el.unpinAllBtn.classList.toggle('hidden', pinned.length === 0);
    }
    if (el.clearHistoryBtn) {
      el.clearHistoryBtn.classList.toggle('hidden', unpinned.length === 0);
    }
    if (el.historyToolbar) {
      el.historyToolbar.classList.toggle('hidden', pinned.length === 0 && unpinned.length === 0);
    }

    if (pinned.length === 0 && unpinned.length === 0) {
      el.historyList.innerHTML = '<div class="empty-state">' + escapeHtml(t('history.empty', { n: MAX_PINNED })) + '</div>';
      return;
    }

    var canDragPinned = pinned.length > 1;
    var parts = [];
    pinned.forEach(function (item, idx) {
      parts.push(buildHistoryRowHtml(item, idx, 'pinned', true, canDragPinned));
    });
    if (pinned.length > 0 && unpinned.length > 0) {
      parts.push('<div class="history-section-divider">' + escapeHtml(t('history.recent')) + '</div>');
    }
    unpinned.forEach(function (item, idx) {
      parts.push(buildHistoryRowHtml(item, idx, 'recent', false, false));
    });
    el.historyList.innerHTML = parts.join('');

    function clearDragIndicators() {
      el.historyList.querySelectorAll('.saved-item').forEach(function (r) {
        r.classList.remove('drag-over-top', 'drag-over-bottom', 'is-dragging');
      });
    }

    el.historyList.querySelectorAll('.saved-item').forEach(function (row) {
      var group = row.getAttribute('data-group');
      var idx = parseInt(row.getAttribute('data-idx'), 10);
      var slide = group === 'pinned' ? pinned[idx] : unpinned[idx];
      if (!slide) return;

      row.addEventListener('click', function () {
        if (Date.now() < suppressHistoryClickUntil) return;
        setPreview(resolveSlideInActiveModule(slide), true, { fromHistory: true });
      });
      row.addEventListener('dblclick', function () {
        if (Date.now() < suppressHistoryClickUntil) return;
        var resolved = resolveSlideInActiveModule(slide);
        if (isLiveVisible() && isSameRenderedSlide(resolved, state.live)) {
          toggleClear();
          return;
        }
        setPreview(resolved, true, { fromHistory: true });
        sendToLive(resolved, true, { skipHistoryReorder: true });
      });
      var pinEl = row.querySelector('.act-pin');
      if (pinEl) {
        pinEl.addEventListener('click', function (evt) {
          evt.stopPropagation();
          togglePinSlide(slide);
        });
      }

      if (group === 'pinned' && canDragPinned) {
        row.addEventListener('pointerdown', function (downEvt) {
          if (downEvt.button !== 0) return;
          if (downEvt.target && downEvt.target.closest && downEvt.target.closest('.act-pin')) return;

          var startX = downEvt.clientX;
          var startY = downEvt.clientY;
          var dragging = false;
          var fromIdx = idx;
          var targetIdx = idx;
          var ghostEl = null;
          var origRects = null;
          var startRect = null;
          var offsetY = 0;
          var z = Math.max(0.5, Number(state.uiZoom) || 1);
          var gapPx = 6;
          var draggedStepY = 0;
          var pinnedRows = [];

          function applyLiveShifts(nextTarget) {
            for (var i = 0; i < pinnedRows.length; i++) {
              if (i === fromIdx) {
                var slotOffset = 0;
                if (nextTarget > fromIdx) {
                  for (var k = fromIdx + 1; k <= nextTarget; k++) {
                    slotOffset += (origRects[k].height / z) + gapPx;
                  }
                } else if (nextTarget < fromIdx) {
                  for (var k2 = nextTarget; k2 < fromIdx; k2++) {
                    slotOffset -= (origRects[k2].height / z) + gapPx;
                  }
                }
                pinnedRows[i].style.transform = slotOffset ? ('translateY(' + Math.round(slotOffset) + 'px)') : '';
              } else if (nextTarget > fromIdx && i > fromIdx && i <= nextTarget) {
                pinnedRows[i].style.transform = 'translateY(' + Math.round(-draggedStepY) + 'px)';
              } else if (nextTarget < fromIdx && i >= nextTarget && i < fromIdx) {
                pinnedRows[i].style.transform = 'translateY(' + Math.round(draggedStepY) + 'px)';
              } else {
                pinnedRows[i].style.transform = '';
              }
            }
          }

          function cleanup() {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerCancel);
            if (ghostEl && ghostEl.parentNode) ghostEl.remove();
            ghostEl = null;
            document.body.classList.remove('is-dragging-pinned');
            pinnedRows.forEach(function (r) {
              r.classList.remove('is-dragging', 'is-shift-animating');
              r.style.transform = '';
            });
          }

          function onPointerMove(moveEvt) {
            if (!dragging) {
              if (Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY) < 5) return;
              dragging = true;
              document.body.classList.add('is-dragging-pinned');
              pinnedRows = Array.prototype.slice.call(el.historyList.querySelectorAll('.saved-item[data-group="pinned"]'));
              origRects = pinnedRows.map(function (r) { return r.getBoundingClientRect(); });
              gapPx = pinnedRows.length > 1 ? Math.max(0, (origRects[1].top - origRects[0].bottom) / z) : 6;
              startRect = origRects[fromIdx];
              offsetY = downEvt.clientY - startRect.top;
              draggedStepY = (startRect.height / z) + gapPx;

              ghostEl = row.cloneNode(true);
              ghostEl.classList.remove('is-dragging');
              ghostEl.classList.add('saved-item-drag-ghost');
              ghostEl.style.left = (startRect.left / z) + 'px';
              ghostEl.style.top = (startRect.top / z) + 'px';
              ghostEl.style.width = (startRect.width / z) + 'px';
              document.body.appendChild(ghostEl);

              row.classList.add('is-dragging');
              pinnedRows.forEach(function (r) { r.classList.add('is-shift-animating'); });
            }

            var minTop = origRects[0].top - 14;
            var maxTop = origRects[origRects.length - 1].bottom - startRect.height + 14;
            var clampedTop = Math.min(maxTop, Math.max(minTop, moveEvt.clientY - offsetY));
            ghostEl.style.top = (clampedTop / z) + 'px';

            var ghostCenterY = clampedTop + startRect.height / 2;
            var nextTarget = 0;
            for (var i = 0; i < origRects.length; i++) {
              if (i === fromIdx) continue;
              var midY = origRects[i].top + origRects[i].height / 2;
              if (ghostCenterY > midY) nextTarget++;
            }
            if (nextTarget !== targetIdx) {
              targetIdx = nextTarget;
              applyLiveShifts(targetIdx);
            }
          }

          function onPointerUp() {
            cleanup();
            if (!dragging) return;
            suppressHistoryClickUntil = Date.now() + 250;
            if (targetIdx === fromIdx) return;
            var moved = state.pinned.splice(fromIdx, 1)[0];
            if (!moved) return;
            state.pinned.splice(targetIdx, 0, moved);
            persistState();
            renderHistory();
          }

          function onPointerCancel() {
            cleanup();
          }

          window.addEventListener('pointermove', onPointerMove);
          window.addEventListener('pointerup', onPointerUp);
          window.addEventListener('pointercancel', onPointerCancel);
        });
      }
    });
  }

  // APPEARANCE CONTROLS
  function renderAppearanceControls() {
    el.themePresetsRow.innerHTML = Store.THEME_PRESETS.map(function (p) {
      var active = state.theme.presetId === p.id;
      return '<button type="button" class="preset-chip' + (active ? ' active' : '') + '" data-preset="' + p.id + '">' +
        '<span class="preset-swatch" style="background:' + p.bgColor + ';box-shadow:inset 0 0 0 3px ' + p.accentColor + '"></span>' +
        escapeHtml(t('preset.' + p.id)) + '</button>';
    }).join('');

    el.themePresetsRow.querySelectorAll('.preset-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pid = btn.getAttribute('data-preset');
        var preset = Store.THEME_PRESETS.find(function (p) { return p.id === pid; });
        if (!preset) return;
        state.theme.presetId = preset.id;
        state.theme.bgColor = preset.bgColor;
        state.theme.bgGradient = preset.bgGradient;
        state.theme.textColor = preset.textColor;
        state.theme.refColor = preset.refColor;
        state.theme.accentColor = preset.accentColor;
        persistState();
        renderAppearanceControls();
        renderMonitors();
        pushThemeToProjector();
      });
    });

    var dimPct = Math.round((state.theme.dimOpacity != null ? state.theme.dimOpacity : 0.55) * 100);
    el.dimSlider.value = String(dimPct);
    el.dimValueLabel.textContent = dimPct + '%';

    var maxFontPx = Number(state.theme.maxFontSize) || 84;
    if (el.maxFontSizeSlider) el.maxFontSizeSlider.value = String(maxFontPx);
    if (el.maxFontSizeLabel) el.maxFontSizeLabel.textContent = maxFontPx + ' px';

    var refSizePx = Number(state.theme.refSize) || 50;
    if (el.refSizeSlider) el.refSizeSlider.value = String(refSizePx);
    if (el.refSizeLabel) el.refSizeLabel.textContent = refSizePx + ' px';

    var dualTrPct = Math.round((Number(state.theme.dualTrScale) || 0.7) * 100);
    if (el.dualTrScaleSlider) el.dualTrScaleSlider.value = String(dualTrPct);
    if (el.dualTrScaleLabel) el.dualTrScaleLabel.textContent = dualTrPct + '%';
    var dualScaleEnabled = (getDualRefMode() === 'inline-end') && !!state.theme.showTranslation;
    if (el.dualTrScaleGroup) el.dualTrScaleGroup.classList.toggle('is-disabled', !dualScaleEnabled);
    if (el.dualTrScaleSlider) el.dualTrScaleSlider.disabled = !dualScaleEnabled;

    if (el.showDualDividerToggle) {
      el.showDualDividerToggle.checked = state.theme.showDualDivider !== false;
    }

    document.querySelectorAll('[data-reset-field]').forEach(function (btn) {
      var field = btn.getAttribute('data-reset-field');
      var isDef = false;
      if (field === 'dimOpacity') {
        isDef = Math.round((Number(state.theme.dimOpacity) || 0) * 100) === Math.round(Store.DEFAULT_THEME.dimOpacity * 100);
      } else if (field === 'maxFontSize') {
        isDef = Number(state.theme.maxFontSize || 84) === Store.DEFAULT_THEME.maxFontSize;
      } else if (field === 'refSize') {
        isDef = Number(state.theme.refSize || 50) === Store.DEFAULT_THEME.refSize;
      } else if (field === 'dualTrScale') {
        isDef = Math.round((Number(state.theme.dualTrScale) || 0.7) * 100) === Math.round(Store.DEFAULT_THEME.dualTrScale * 100);
      }
      btn.classList.toggle('is-default', isDef);
    });

    if (el.textColorInput) {
      el.textColorInput.value = state.theme.textColor || '#f8fafc';
    }
    if (el.refColorInput) {
      el.refColorInput.value = state.theme.refColor || '#93c5fd';
    }

    if (el.showTranslationToggle) {
      el.showTranslationToggle.checked = !!state.theme.showTranslation;
      el.showTranslationToggle.disabled = false;
      var trChip = el.showTranslationToggle.closest('.toggle-chip');
      if (trChip) {
        trChip.classList.remove('is-locked');
        trChip.title = '';
      }
    }

    document.querySelectorAll('[data-dual-layout]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-dual-layout') === getDualLayout());
    });
    document.querySelectorAll('[data-sec-style]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-sec-style') === (state.theme.secondaryStyle || 'dim'));
    });
    document.querySelectorAll('[data-dual-ref-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-dual-ref-mode') === getDualRefMode());
    });

    if (state.theme.bgVideoUrl) {
      el.removeBgBtn.classList.remove('hidden');
      el.bgFileName.textContent = state.theme.bgVideoName || state.bgFileName || t('app.activeImage');
    } else if (state.theme.bgImageDataUrl) {
      el.removeBgBtn.classList.remove('hidden');
      el.bgFileName.textContent = state.bgFileName || t('app.activeImage');
    } else {
      el.removeBgBtn.classList.add('hidden');
      el.bgFileName.textContent = t('app.noImage');
    }

    document.querySelectorAll('[data-clear-mode]').forEach(function (b) {
      var mode = state.theme.clearToBlack ? 'black' : 'bg';
      b.classList.toggle('active', b.getAttribute('data-clear-mode') === mode);
    });
    if (el.quickClearToBlackToggle) {
      el.quickClearToBlackToggle.checked = !!state.theme.clearToBlack;
    }
    if (el.quickShowTranslationToggle) {
      el.quickShowTranslationToggle.checked = !!state.theme.showTranslation;
    }
    if (el.quickFontSizeLabel) {
      el.quickFontSizeLabel.textContent = maxFontPx + ' px';
    }
    if (el.quickFontDecBtn) el.quickFontDecBtn.disabled = maxFontPx <= 44;
    if (el.quickFontIncBtn) el.quickFontIncBtn.disabled = maxFontPx >= 120;

    if (el.fontFamilySelect) {
      var curFont = String(state.theme.fontFamily || 'sans');
      var hasOption = Array.prototype.some.call(el.fontFamilySelect.options || [], function (o) {
        return o.value === curFont;
      });
      if (!hasOption && curFont.indexOf('sys:') === 0 && el.systemFontsOptgroup) {
        var dynOpt = document.createElement('option');
        dynOpt.value = curFont;
        dynOpt.textContent = curFont.slice(4);
        el.systemFontsOptgroup.appendChild(dynOpt);
        el.systemFontsOptgroup.hidden = false;
        hasOption = true;
      }
      el.fontFamilySelect.value = hasOption ? curFont : 'sans';
    }
    document.querySelectorAll('[data-clear-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.clearToBlack = b.getAttribute('data-clear-mode') === 'black';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-weight]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-weight') === String(state.theme.fontWeight || '600'));
    });
    document.querySelectorAll('[data-lh]').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-lh')) === Number(state.theme.lineHeight || 1.32));
    });
    document.querySelectorAll('[data-pad]').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-pad')) === Number(state.theme.paddingPct || 7));
    });
    document.querySelectorAll('[data-align]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-align') === state.theme.textAlign);
    });
    document.querySelectorAll('[data-ref-align]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ref-align') === (state.theme.refAlign || 'right'));
    });
    document.querySelectorAll('[data-ref-vpos]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ref-vpos') === (state.theme.refVPos || 'bottom'));
    });
  }

  // SETTINGS MODAL, UI THEME & LAYOUT
  function applyUiTheme() {
    var themeId = state.uiTheme || 'dark-graphite';
    document.body.setAttribute('data-ui-theme', themeId);
    if (el.metaThemeColor && UI_THEME_META_COLORS[themeId]) {
      el.metaThemeColor.setAttribute('content', UI_THEME_META_COLORS[themeId]);
    }
    document.querySelectorAll('button[data-ui-theme]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ui-theme') === themeId);
    });
    var api = getNativeApi();
    if (api && typeof api.set_window_theme === 'function') {
      api.set_window_theme(themeId).catch(function () {});
    }
  }

  function getTargetSplitPct() {
    if (state.splitPct != null && !isNaN(Number(state.splitPct))) {
      return Number(state.splitPct);
    }
    return state.layout === 'wide-monitors' ? 38 : 46;
  }

  function clampSplitPct(pct) {
    var availW = (el.workspace && el.workspace.clientWidth) ? (el.workspace.clientWidth - 16) : 1100;
    var safeW = Math.max(availW, 820);
    var minPct = Math.max(32, (360 / safeW) * 100);
    var maxPct = Math.min(58, ((safeW - 8 - 460) / safeW) * 100);
    if (maxPct < minPct) return 46;
    return Math.min(maxPct, Math.max(minPct, pct));
  }

  function setSplitCssVar(pct) {
    var clamped = clampSplitPct(pct);
    document.documentElement.style.setProperty('--split-left', clamped.toFixed(2) + '%');
    return clamped;
  }

  function applyLayout() {
    var clamped = setSplitCssVar(getTargetSplitPct());
    document.querySelectorAll('[data-layout]').forEach(function (b) {
      var lay = b.getAttribute('data-layout');
      var isMatch = (lay === 'standard' && Math.abs(clamped - 46) < 0.6) ||
        (lay === 'wide-monitors' && Math.abs(clamped - 38) < 0.6);
      b.classList.toggle('active', isMatch);
    });
    window.setTimeout(function () {
      renderMonitors();
    }, 30);
  }

  function applyVerseFontSize() {
    var sz = Math.min(24, Math.max(12, Number(state.verseFontSize) || 14));
    state.verseFontSize = sz;
    if (el.versesList) {
      el.versesList.style.setProperty('--verse-font-size', sz + 'px');
    }
    if (el.verseFontSizeSlider) {
      el.verseFontSizeSlider.value = String(sz);
    }
    if (el.verseFontSizeLabel) {
      el.verseFontSizeLabel.textContent = sz + 'px';
    }
    if (el.verseFontIncBtn) {
      el.verseFontIncBtn.disabled = sz >= 24;
    }
    if (el.verseFontDecBtn) {
      el.verseFontDecBtn.disabled = sz <= 12;
    }
  }

  function applyVerseFontButtonsVisibility() {
    var show = state.showVerseFontButtons !== false;
    if (el.verseFontQuickGroup) {
      el.verseFontQuickGroup.classList.toggle('hidden', !show);
    }
    if (el.showVerseFontButtonsToggle) {
      el.showVerseFontButtonsToggle.checked = show;
    }
  }

  function applyDemoTranslationsUi() {
    if (!isDemoMode()) return;
    var msg = t('demo.desktopOnly');
    [el.openBiblesFolderBtn, el.rescanModulesBtn, el.importModuleBtn].forEach(function (btn) {
      if (!btn) return;
      btn.disabled = true;
      btn.classList.add('is-demo-disabled');
      btn.title = msg;
    });
    if (el.infoModOpenFolderBtn) {
      el.infoModOpenFolderBtn.disabled = true;
      el.infoModOpenFolderBtn.classList.add('is-demo-disabled');
      el.infoModOpenFolderBtn.title = msg;
    }
  }

  function applyUiLang() {
    var lang = state.uiLang === 'en' ? 'en' : 'uk';
    state.uiLang = lang;
    if (I18n) {
      I18n.setLang(lang);
      document.title = I18n.t('app.pageTitle');
      I18n.applyDom(document);
    }
    document.querySelectorAll('[data-ui-lang]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ui-lang') === lang);
    });
    renderModuleSelect();
    updateBookPickerButton();
    updateVersesSelection(false);
    renderHistory();
    renderAppearanceControls();
    renderModulesManageList();
    renderHotkeysConfig();
    applyBehaviorControls();
    applyDemoTranslationsUi();
    updateBrowserFullscreenBtn();
    setProjectorConnected(state.projectorConnected);
    refreshNativeScreens();
    renderMonitors();
    sync.send({ type: 'UI_LANG_STATE', uiLang: lang });
  }

  function applyUiZoom() {
    var z = Number(state.uiZoom) || 1.1;
    if ([0.9, 1, 1.1, 1.25].indexOf(z) === -1) z = 1.1;
    state.uiZoom = z;
    document.documentElement.style.zoom = (z === 1) ? '' : String(z);
    document.querySelectorAll('[data-uizoom]').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-uizoom')) === z);
    });
    setSplitCssVar(getTargetSplitPct());
    window.setTimeout(renderMonitors, 30);
  }

  var HOTKEY_ACTIONS = [
    { id: 'searchRef', labelKey: 'hk.searchRef', descKey: 'hk.searchRefDesc' },
    { id: 'searchText', labelKey: 'hk.searchText', descKey: 'hk.searchTextDesc' },
    { id: 'openBooks', labelKey: 'hk.openBooks', descKey: 'hk.openBooksDesc' },
    { id: 'sendLive', labelKey: 'hk.sendLive', descKey: 'hk.sendLiveDesc' },
    { id: 'prevVerse', labelKey: 'hk.prevVerse', descKey: 'hk.prevVerseDesc' },
    { id: 'nextVerse', labelKey: 'hk.nextVerse', descKey: 'hk.nextVerseDesc' },
    { id: 'toggleBlack', labelKey: 'hk.toggleBlack', descKey: 'hk.toggleBlackDesc' },
    { id: 'toggleClear', labelKey: 'hk.toggleClear', descKey: 'hk.toggleClearDesc' }
  ];

  function formatSingleKeyCode(code) {
    if (!code) return '—';
    var map = {
      ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
      Enter: 'Enter', NumpadEnter: 'Enter', Space: 'Space',
      PageUp: 'PgUp', PageDown: 'PgDn', Home: 'Home', End: 'End',
      Backspace: 'Bksp', Delete: 'Del', Tab: 'Tab', Slash: '/'
    };
    if (map[code]) return map[code];
    if (code.indexOf('Key') === 0) return code.slice(3);
    if (code.indexOf('Digit') === 0) return code.slice(5);
    if (code.indexOf('Numpad') === 0) return 'Num ' + code.slice(6);
    return code;
  }

  function formatKeyCode(binding) {
    if (!binding) return '—';
    var parts = String(binding).split('+');
    if (parts.length === 1) return formatSingleKeyCode(parts[0]);
    var mods = parts.slice(0, -1);
    var base = formatSingleKeyCode(parts[parts.length - 1]);
    return mods.concat([base]).join('+');
  }

  function encodeKeyEvent(evt) {
    var parts = [];
    if (evt.ctrlKey || evt.metaKey) parts.push('Ctrl');
    if (evt.altKey) parts.push('Alt');
    if (evt.shiftKey) parts.push('Shift');
    parts.push(evt.code);
    return parts.join('+');
  }

  function hasModifierInBinding(binding) {
    return String(binding || '').indexOf('+') !== -1;
  }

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

  function updateAirControlKeyLabels() {
    var hk = state.hotkeys || Store.DEFAULT_HOTKEYS;
    if (el.kbdSearchRef) el.kbdSearchRef.textContent = formatKeyCode(hk.searchRef);
    if (el.helpSearchRefKbd) el.helpSearchRefKbd.textContent = formatKeyCode(hk.searchRef);
    if (el.kbdSearchText) el.kbdSearchText.textContent = formatKeyCode(hk.searchText);
    var openBooksKey = formatKeyCode(hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks);
    if (el.kbdOpenBooks) el.kbdOpenBooks.textContent = openBooksKey;
    if (el.openBookPickerBtn) el.openBookPickerBtn.title = t('nav.bookPickerTitle') + ' (' + openBooksKey + ')';
    if (el.kbdSendLive) el.kbdSendLive.textContent = formatKeyCode(hk.sendLive);
    if (el.kbdToggleBlack) el.kbdToggleBlack.textContent = formatKeyCode(hk.toggleBlack);
    if (el.kbdToggleClear) el.kbdToggleClear.textContent = formatKeyCode(hk.toggleClear);

    var prevArrow = state.arrowMode === 'horizontal' ? '←' : '↑';
    var nextArrow = state.arrowMode === 'horizontal' ? '→' : '↓';
    if (hk.prevVerse !== 'ArrowUp' && hk.prevVerse !== 'ArrowLeft') {
      prevArrow = formatKeyCode(hk.prevVerse);
    }
    if (hk.nextVerse !== 'ArrowDown' && hk.nextVerse !== 'ArrowRight') {
      nextArrow = formatKeyCode(hk.nextVerse);
    }
    var arrowSvgMap = {
      '↑': 'arrow-up',
      '↓': 'arrow-down',
      '←': 'arrow-left',
      '→': 'arrow-right'
    };
    if (el.prevVerseBtn) {
      if (arrowSvgMap[prevArrow]) {
        el.prevVerseBtn.innerHTML = getUiIconSvg(arrowSvgMap[prevArrow]);
      } else {
        el.prevVerseBtn.textContent = prevArrow;
      }
      el.prevVerseBtn.title = t('air.prevTitle', { key: prevArrow });
    }
    if (el.nextVerseBtn) {
      if (arrowSvgMap[nextArrow]) {
        el.nextVerseBtn.innerHTML = getUiIconSvg(arrowSvgMap[nextArrow]);
      } else {
        el.nextVerseBtn.textContent = nextArrow;
      }
      el.nextVerseBtn.title = t('air.nextTitle', { key: nextArrow });
    }
  }

  function renderHotkeysConfig() {
    if (!el.hotkeysConfigList) return;
    var hk = state.hotkeys || Store.DEFAULT_HOTKEYS;
    el.hotkeysConfigList.innerHTML = HOTKEY_ACTIONS.map(function (act) {
      var isRec = recordingHotkeyAction === act.id;
      var label = isRec ? t('settings.pressKey') : formatKeyCode(hk[act.id]);
      return '<div class="settings-card-row compact-row">' +
        '<div class="settings-row-info">' +
        '<div class="settings-row-label">' + escapeHtml(t(act.labelKey)) + '</div>' +
        '<div class="settings-row-desc">' + escapeHtml(t(act.descKey)) + '</div>' +
        '</div>' +
        '<button type="button" class="hotkey-bind-btn' + (isRec ? ' recording' : '') + '" data-hotkey-action="' + act.id + '">' +
        escapeHtml(label) +
        '</button>' +
        '</div>';
    }).join('');

    el.hotkeysConfigList.querySelectorAll('.hotkey-bind-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var actionId = btn.getAttribute('data-hotkey-action');
        recordingHotkeyAction = (recordingHotkeyAction === actionId) ? null : actionId;
        renderHotkeysConfig();
      });
    });
  }

  function applyBehaviorControls() {
    var ms = (state.theme.transitionMs != null) ? Number(state.theme.transitionMs) : 240;
    document.querySelectorAll('[data-transition]').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-transition')) === ms);
    });
    var arrowCodes = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    var hk = state.hotkeys || Store.DEFAULT_HOTKEYS;
    var usesArrows = arrowCodes.indexOf(hk.prevVerse) !== -1 || arrowCodes.indexOf(hk.nextVerse) !== -1;
    if (el.arrowModeRow) {
      el.arrowModeRow.classList.toggle('hidden', !usesArrows);
    }
    document.querySelectorAll('[data-arrow-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-arrow-mode') === (state.arrowMode || 'both'));
    });
    updateAirControlKeyLabels();
  }

  function formatModBadgeLabel(fmt) {
    if (fmt === 'mybible-sqlite3') return 'MyBible SQLite3';
    if (fmt === 'osis-xml') return 'OSIS XML';
    if (fmt === 'beblia-xml') return 'Beblia XML';
    if (fmt === 'opensong-xml') return 'OpenSong XML';
    return 'Zefania XML';
  }

  function formatModFullFormatName(fmt) {
    if (fmt === 'mybible-sqlite3') return 'MyBible SQLite3 (.SQLite3)';
    if (fmt === 'osis-xml') return 'OSIS XML (.xml)';
    if (fmt === 'beblia-xml') return 'Beblia XML (.xml)';
    if (fmt === 'opensong-xml') return 'OpenSong XML (.xmm)';
    return 'Zefania XML (.xml)';
  }

  var editingModId = null;

  function closeEditModModal() {
    editingModId = null;
    if (el.editModModal) el.editModModal.classList.add('hidden');
  }

  function openEditModModal(modId) {
    var mod = state.modules.find(function (m) { return m.id === modId; });
    if (!mod || !el.editModModal) return;
    editingModId = modId;
    if (el.editModNameInput) el.editModNameInput.value = mod.name || '';
    if (el.editModShortInput) el.editModShortInput.value = getModuleShortName(mod);
    if (el.editModLangSelect) {
      var l = String(mod.language || 'uk').toLowerCase();
      el.editModLangSelect.value = ['uk', 'ru', 'en', 'pl', 'de'].indexOf(l) !== -1 ? l : 'other';
    }
    el.editModModal.classList.remove('hidden');
    if (el.editModNameInput) el.editModNameInput.focus();
  }

  function closeInfoModModal() {
    if (el.infoModModal) el.infoModModal.classList.add('hidden');
  }

  function openInfoModModal(modId) {
    var mod = state.modules.find(function (m) { return m.id === modId; });
    if (!mod || !el.infoModModal || !el.infoModGrid) return;
    var bookCount = typeof mod.booksCount === 'number' && mod.booksCount > 0
      ? mod.booksCount
      : (Array.isArray(mod.books) ? mod.books.length : 0);
    var versesCount = typeof mod.versesCount === 'number' ? mod.versesCount : 0;
    var versText = mod.versification === 'synodal' ? t('modInfo.versSynodal') : t('modInfo.versWestern');
    var langLabel = mod.language ? (formatCatalogLangLabel(mod.language, mod.language) + ' (' + mod.language + ')') : '—';
    var srcLabel = mod.onlineSourceId
      ? t('modInfo.srcOnline', { id: mod.onlineSourceId })
      : (mod.isStarter ? t('modInfo.srcStarter') : t('modInfo.srcLocal'));

    var rows = [
      [t('modInfo.name'), mod.name || '—'],
      [t('modInfo.shortName'), getModuleShortName(mod) || '—'],
      [t('modInfo.stats'), t('modInfo.versesCount', { b: bookCount, v: versesCount.toLocaleString() })],
      [t('modInfo.language'), langLabel],
      [t('modInfo.versification'), versText],
      [t('modInfo.format'), formatModFullFormatName(mod.format)],
      [t('modInfo.file'), mod.filename || '—'],
      [t('modInfo.source'), srcLabel]
    ];
    el.infoModGrid.innerHTML = rows.map(function (r) {
      return '<div class="mod-info-row">' +
        '<span class="mod-info-key">' + escapeHtml(r[0]) + '</span>' +
        '<span class="mod-info-val">' + escapeHtml(r[1]) + '</span>' +
        '</div>';
    }).join('');
    el.infoModModal.classList.remove('hidden');
  }

  var pendingReorderPromise = Promise.resolve();

  function applyModulesOrder(newModules) {
    state.modules = newModules;
    renderModulesManageList();
    renderModuleSelect();
    var orderedIds = state.modules.map(function (m) { return m.id; });
    pendingReorderPromise = Store.reorderModules(orderedIds).catch(function () {});
  }

  function triggerDeleteModule(modId) {
    if (isDemoMode()) {
      showToast(t('demo.desktopOnly'));
      return;
    }
    if (state.modules.length <= 1) {
      showToast(t('toast.keepOneTranslation'));
      return;
    }
    var modObj = state.modules.find(function (m) { return m.id === modId; });
    var modName = (modObj && modObj.name) || modId;
    openConfirmDialog({
      title: t('confirm.deleteModTitle'),
      message: t('confirm.deleteModBody', { name: modName }),
      confirmLabel: t('confirm.deleteBtn'),
      onConfirm: function () {
        Store.deleteModule(modId).then(function () {
          state.modules = state.modules.filter(function (m) { return m.id !== modId; });
          if (state.moduleOverrides && state.moduleOverrides[modId]) {
            delete state.moduleOverrides[modId];
          }
          if (state.secondaryModuleId === modId) {
            state.secondaryModuleId = null;
          }
          if (state.activeModuleId === modId && state.modules.length > 0) {
            state.activeModuleId = state.modules[0].id;
          }
          persistState();
          renderModuleSelect();
          renderAppearanceControls();
          renderModulesManageList();
          ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
            refreshPreviewInActivePair();
            renderMonitors();
            updateBookPickerButton();
            renderVersesList(false, true);
            showToast(t('toast.moduleRemoved'));
          });
        }).catch(function (err) {
          showToast((err && err.message) || t('toast.moduleImportError'), 'error');
        });
      }
    });
  }

  function renderModulesManageList() {
    if (!el.modulesManageList) return;
    if (!state.modules || state.modules.length === 0) {
      el.modulesManageList.innerHTML = '<div class="empty-state">' + escapeHtml(t('settings.noModules')) + '</div>';
      return;
    }

    var canReorder = state.modules.length > 1;
    var dragSvg = '<span class="saved-item-drag" title="' + escapeHtml(t('settings.modDragTitle')) + '" aria-hidden="true">' +
      '<svg class="saved-item-drag-svg" viewBox="0 0 12 18" width="14" height="20" fill="currentColor">' +
      '<circle cx="3.5" cy="4" r="1.5"/><circle cx="8.5" cy="4" r="1.5"/>' +
      '<circle cx="3.5" cy="9" r="1.5"/><circle cx="8.5" cy="9" r="1.5"/>' +
      '<circle cx="3.5" cy="14" r="1.5"/><circle cx="8.5" cy="14" r="1.5"/>' +
      '</svg></span>';
    var moreSvg = '<svg class="ui-svg" viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">' +
      '<circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/>' +
      '</svg>';

    el.modulesManageList.innerHTML = state.modules.map(function (mod, idx) {
      var hidden = isModuleHidden(mod.id);
      var customLabel = getModuleShortName(mod);
      return '<div class="module-manage-row' + (canReorder ? ' is-draggable' : '') + '" data-mod-id="' + escapeHtml(mod.id) + '" data-mod-idx="' + idx + '">' +
        '<div class="module-manage-left">' +
        (canReorder ? dragSvg : '') +
        '<input type="checkbox" class="mod-vis-toggle" title="' + escapeHtml(t('settings.modShowTitle')) + '"' + (hidden ? '' : ' checked') + '>' +
        '<div class="module-manage-info">' +
        '<div class="module-manage-name">' + escapeHtml(mod.name) + '</div>' +
        '<div class="module-manage-meta">' + escapeHtml(customLabel) + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="module-manage-right">' +
        '<span class="mod-short-label">' + escapeHtml(t('settings.modOnSlide')) + '</span>' +
        '<input type="text" class="mod-short-input" value="' + escapeHtml(customLabel) + '" placeholder="' + escapeHtml(mod.shortName || mod.name) + '" maxlength="24">' +
        '<button type="button" class="btn-icon mod-more-btn" title="' + escapeHtml(t('settings.modMoreTitle')) + '" aria-label="' + escapeHtml(t('settings.modMoreTitle')) + '">' + moreSvg + '</button>' +
        '</div>' +
        '</div>';
    }).join('');

    el.modulesManageList.querySelectorAll('.module-manage-row').forEach(function (row, idx) {
      var modId = row.getAttribute('data-mod-id');
      var visToggle = row.querySelector('.mod-vis-toggle');
      var shortInput = row.querySelector('.mod-short-input');
      var metaEl = row.querySelector('.module-manage-meta');
      var moreBtn = row.querySelector('.mod-more-btn');

      if (canReorder) {
        row.addEventListener('pointerdown', function (downEvt) {
          if (downEvt.button !== 0) return;
          if (downEvt.target && downEvt.target.closest && downEvt.target.closest('input, button, .mod-more-btn')) return;

          var startX = downEvt.clientX;
          var startY = downEvt.clientY;
          var dragging = false;
          var fromIdx = idx;
          var targetIdx = idx;
          var ghostEl = null;
          var origRects = null;
          var startRect = null;
          var offsetY = 0;
          var z = Math.max(0.5, Number(state.uiZoom) || 1);
          var gapPx = 0;
          var draggedStepY = 0;
          var modRows = [];

          function applyLiveShifts(nextTarget) {
            for (var i = 0; i < modRows.length; i++) {
              if (i === fromIdx) {
                var slotOffset = 0;
                if (nextTarget > fromIdx) {
                  for (var k = fromIdx + 1; k <= nextTarget; k++) {
                    slotOffset += (origRects[k].height / z) + gapPx;
                  }
                } else if (nextTarget < fromIdx) {
                  for (var k2 = nextTarget; k2 < fromIdx; k2++) {
                    slotOffset -= (origRects[k2].height / z) + gapPx;
                  }
                }
                modRows[i].style.transform = slotOffset ? ('translateY(' + Math.round(slotOffset) + 'px)') : '';
              } else if (nextTarget > fromIdx && i > fromIdx && i <= nextTarget) {
                modRows[i].style.transform = 'translateY(' + Math.round(-draggedStepY) + 'px)';
              } else if (nextTarget < fromIdx && i >= nextTarget && i < fromIdx) {
                modRows[i].style.transform = 'translateY(' + Math.round(draggedStepY) + 'px)';
              } else {
                modRows[i].style.transform = '';
              }
            }
          }

          function cleanup() {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerCancel);
            if (ghostEl && ghostEl.parentNode) ghostEl.remove();
            ghostEl = null;
            modRows.forEach(function (r) {
              r.classList.remove('is-dragging', 'is-shift-animating');
              r.style.transform = '';
            });
          }

          function onPointerMove(moveEvt) {
            if (!dragging) {
              if (Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY) < 5) return;
              dragging = true;
              modRows = Array.prototype.slice.call(el.modulesManageList.querySelectorAll('.module-manage-row'));
              origRects = modRows.map(function (r) { return r.getBoundingClientRect(); });
              gapPx = modRows.length > 1 ? Math.max(0, (origRects[1].top - origRects[0].bottom) / z) : 0;
              startRect = origRects[fromIdx];
              offsetY = downEvt.clientY - startRect.top;
              draggedStepY = (startRect.height / z) + gapPx;

              ghostEl = row.cloneNode(true);
              ghostEl.classList.remove('is-dragging');
              ghostEl.classList.add('mod-drag-ghost');
              ghostEl.style.left = (startRect.left / z) + 'px';
              ghostEl.style.top = (startRect.top / z) + 'px';
              ghostEl.style.width = (startRect.width / z) + 'px';
              document.body.appendChild(ghostEl);

              row.classList.add('is-dragging');
              modRows.forEach(function (r) { r.classList.add('is-shift-animating'); });
            }

            var minTop = origRects[0].top - 14;
            var maxTop = origRects[origRects.length - 1].bottom - startRect.height + 14;
            var clampedTop = Math.min(maxTop, Math.max(minTop, moveEvt.clientY - offsetY));
            ghostEl.style.top = (clampedTop / z) + 'px';

            var ghostCenterY = clampedTop + startRect.height / 2;
            var nextTarget = 0;
            for (var i = 0; i < origRects.length; i++) {
              if (i === fromIdx) continue;
              var midY = origRects[i].top + origRects[i].height / 2;
              if (ghostCenterY > midY) nextTarget++;
            }
            if (nextTarget !== targetIdx) {
              targetIdx = nextTarget;
              applyLiveShifts(targetIdx);
            }
          }

          function onPointerUp() {
            cleanup();
            if (!dragging || targetIdx === fromIdx) return;
            var copy = state.modules.slice();
            var moved = copy.splice(fromIdx, 1)[0];
            if (!moved) return;
            copy.splice(targetIdx, 0, moved);
            applyModulesOrder(copy);
          }

          function onPointerCancel() {
            cleanup();
          }

          window.addEventListener('pointermove', onPointerMove);
          window.addEventListener('pointerup', onPointerUp);
          window.addEventListener('pointercancel', onPointerCancel);
        });
      }

      if (visToggle) {
        visToggle.addEventListener('change', function () {
          var nextHidden = !visToggle.checked;
          if (nextHidden) {
            var remaining = state.modules.filter(function (m) { return m.id !== modId && !isModuleHidden(m.id); });
            if (remaining.length === 0) {
              visToggle.checked = true;
              showToast(t('toast.keepOneTranslation'));
              return;
            }
          }
          state.moduleOverrides = state.moduleOverrides || {};
          state.moduleOverrides[modId] = Object.assign({}, state.moduleOverrides[modId], { hidden: nextHidden });
          var modEntry = state.modules.find(function (m) { return m.id === modId; });
          if (modEntry) modEntry.hidden = nextHidden;
          if (nextHidden && state.secondaryModuleId === modId) {
            state.secondaryModuleId = null;
          }
          Store.updateModuleMeta(modId, { hidden: nextHidden }).catch(function () {});
          persistState();
          renderModuleSelect();
          renderAppearanceControls();
          ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
            refreshPreviewInActivePair();
            renderMonitors();
            updateBookPickerButton();
            renderVersesList(false, true);
          });
        });
      }

      if (shortInput) {
        shortInput.addEventListener('input', function () {
          var val = shortInput.value.trim();
          state.moduleOverrides = state.moduleOverrides || {};
          state.moduleOverrides[modId] = Object.assign({}, state.moduleOverrides[modId], { shortName: val });
          persistState();

          var mod = state.modules.find(function (m) { return m.id === modId; });
          if (metaEl && mod) {
            metaEl.textContent = getModuleShortName(mod);
          }
          if (mod && (modId === state.activeModuleId || modId === state.secondaryModuleId)) {
            var nextLabel = getModuleShortName(mod);
            if (state.preview && state.preview.reference) {
              if (modId === state.activeModuleId) state.preview.translation = nextLabel;
              state.preview = enrichSlideWithSecondary(state.preview);
            }
            if (state.live && state.live.reference) {
              if (modId === state.activeModuleId) state.live.translation = nextLabel;
              if (modId === state.secondaryModuleId && state.live.secondary) {
                state.live.secondary.translation = nextLabel;
              }
              pushLiveToProjector();
            }
            renderModuleSelect();
            renderMonitors();
          }
        });
        shortInput.addEventListener('blur', function () {
          var val = shortInput.value.trim();
          if (val) Store.updateModuleMeta(modId, { shortName: val }).catch(function () {});
        });
      }

      if (moreBtn) {
        moreBtn.addEventListener('click', function (evt) {
          evt.stopPropagation();
          var r = moreBtn.getBoundingClientRect();
          showContextMenu(r.right - 200, r.bottom + 4, [
            {
              label: t('settings.modEdit'),
              iconHtml: '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5a1.5 1.5 0 0 1 2.1 2.1L5.4 12.8 2 14l1.2-3.4z"/></svg>',
              action: function () { openEditModModal(modId); }
            },
            {
              label: t('settings.modInfo'),
              iconHtml: '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 4.8v.4"/></svg>',
              action: function () { openInfoModModal(modId); }
            },
            { separator: true },
            {
              label: t('confirm.deleteBtn'),
              danger: true,
              disabled: isDemoMode() || state.modules.length <= 1,
              iconHtml: '<svg class="ui-svg" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5h11M6 4.5V3h4v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5"/></svg>',
              action: function () { triggerDeleteModule(modId); }
            }
          ]);
        });
      }
    });
  }

  if (el.closeEditModBtn) el.closeEditModBtn.addEventListener('click', closeEditModModal);
  if (el.cancelEditModBtn) el.cancelEditModBtn.addEventListener('click', closeEditModModal);
  if (el.editModModal) {
    el.editModModal.addEventListener('click', function (evt) {
      if (evt.target === el.editModModal) closeEditModModal();
    });
  }
  if (el.saveEditModBtn) {
    el.saveEditModBtn.addEventListener('click', function () {
      if (!editingModId) return;
      var modId = editingModId;
      var nextName = (el.editModNameInput ? el.editModNameInput.value : '').trim();
      var nextShort = (el.editModShortInput ? el.editModShortInput.value : '').trim();
      var nextLang = el.editModLangSelect ? el.editModLangSelect.value : 'uk';
      if (!nextName) return;
      el.saveEditModBtn.disabled = true;
      Store.updateModuleMeta(modId, { name: nextName, shortName: nextShort, language: nextLang })
        .then(function (updated) {
          var idx = state.modules.findIndex(function (m) { return m.id === modId; });
          if (idx !== -1 && updated) {
            state.modules[idx] = Object.assign({}, state.modules[idx], updated);
          }
          if (nextShort) {
            state.moduleOverrides = state.moduleOverrides || {};
            state.moduleOverrides[modId] = Object.assign({}, state.moduleOverrides[modId], { shortName: nextShort });
          }
          persistState();
          renderModulesManageList();
          renderModuleSelect();
          if (modId === state.activeModuleId || modId === state.secondaryModuleId) {
            var activeMod = getActiveModule();
            if (state.preview && state.preview.reference && activeMod) {
              if (modId === state.activeModuleId) state.preview.translation = getModuleShortName(activeMod);
              state.preview = enrichSlideWithSecondary(state.preview);
            }
            if (state.live && state.live.reference && activeMod) {
              if (modId === state.activeModuleId) state.live.translation = getModuleShortName(activeMod);
              var secMod = getSecondaryModule();
              if (modId === state.secondaryModuleId && state.live.secondary && secMod) {
                state.live.secondary.translation = getModuleShortName(secMod);
              }
              pushLiveToProjector();
            }
            renderMonitors();
          }
          closeEditModModal();
          showToast(t('modEdit.savedToast'), 'success');
        })
        .catch(function (err) {
          showToast((err && err.message) || t('toast.moduleImportError'), 'error');
        })
        .finally(function () {
          if (el.saveEditModBtn) el.saveEditModBtn.disabled = false;
        });
    });
  }

  if (el.closeInfoModBtn) el.closeInfoModBtn.addEventListener('click', closeInfoModModal);
  if (el.okInfoModBtn) el.okInfoModBtn.addEventListener('click', closeInfoModModal);
  if (el.infoModModal) {
    el.infoModModal.addEventListener('click', function (evt) {
      if (evt.target === el.infoModModal) closeInfoModModal();
    });
  }
  if (el.infoModOpenFolderBtn) {
    el.infoModOpenFolderBtn.addEventListener('click', function () {
      if (isDemoMode()) {
        showToast(t('demo.desktopOnly'));
        return;
      }
      Store.openBiblesFolder().catch(function () {});
    });
  }

  function openSettings(tabName) {
    hideContextMenu();
    hideRefDropdown();
    hideTextDropdown();
    closeBookPicker();
    if (typeof tabName === 'string' && tabName) {
      document.querySelectorAll('.settings-nav-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-settings-tab') === tabName);
      });
      document.querySelectorAll('.settings-pane').forEach(function (p) {
        p.classList.toggle('active', p.id === 'settings-tab-' + tabName);
      });
    }
    renderModulesManageList();
    renderHotkeysConfig();
    refreshNativeScreens();
    setBookPickerView(state.bookPickerView, false);
    applyUiTheme();
    applyVerseFontSize();
    applyUiZoom();
    applyBehaviorControls();
    applyLayout();
    settingsOpen = true;
    el.settingsOverlay.classList.remove('hidden');
  }

  function closeSettings() {
    recordingHotkeyAction = null;
    settingsOpen = false;
    el.settingsOverlay.classList.add('hidden');
  }

  // WIRE EVENTS
  if (el.openHelpBtn) {
    el.openHelpBtn.addEventListener('click', function () { openSettings('help'); });
  }
  if (el.openSettingsBtn) {
    el.openSettingsBtn.addEventListener('click', function () {
      var activeNav = document.querySelector('.settings-nav-btn.active');
      var activeTab = activeNav ? activeNav.getAttribute('data-settings-tab') : '';
      openSettings(activeTab === 'help' ? 'general' : undefined);
    });
  }
  if (el.closeSettingsBtn) {
    el.closeSettingsBtn.addEventListener('click', closeSettings);
  }
  if (el.settingsOverlay) {
    el.settingsOverlay.addEventListener('click', function (evt) {
      if (evt.target === el.settingsOverlay) closeSettings();
    });
  }
  document.querySelectorAll('[data-ui-lang]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.uiLang = b.getAttribute('data-ui-lang') === 'en' ? 'en' : 'uk';
      persistState();
      applyUiLang();
    });
  });

  document.querySelectorAll('button[data-ui-theme]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.uiTheme = b.getAttribute('data-ui-theme') || 'dark-graphite';
      persistState();
      applyUiTheme();
    });
  });

  document.querySelectorAll('[data-layout]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.layout = b.getAttribute('data-layout') || 'standard';
      state.splitPct = state.layout === 'wide-monitors' ? 38 : 46;
      persistState();
      applyLayout();
    });
  });

  if (el.workspaceSplitter && el.workspace) {
    var splitDragging = false;
    var splitStartX = 0;
    var splitStartW = 1000;
    var splitStartPct = 46;
    var splitCurPct = 46;
    var splitRaf = 0;

    el.workspaceSplitter.addEventListener('pointerdown', function (evt) {
      if (evt.button !== 0) return;
      evt.preventDefault();
      splitDragging = true;
      splitStartX = evt.clientX;
      var rect = el.workspace.getBoundingClientRect();
      splitStartW = Math.max(rect.width - 16, 600);
      splitStartPct = clampSplitPct(getTargetSplitPct());
      splitCurPct = splitStartPct;
      el.workspaceSplitter.classList.add('is-dragging');
      document.body.classList.add('is-resizing-split');
      try {
        el.workspaceSplitter.setPointerCapture(evt.pointerId);
      } catch (e) {}
    });

    el.workspaceSplitter.addEventListener('pointermove', function (evt) {
      if (!splitDragging) return;
      var deltaPct = ((evt.clientX - splitStartX) / splitStartW) * 100;
      splitCurPct = setSplitCssVar(splitStartPct + deltaPct);
      if (!splitRaf) {
        splitRaf = window.requestAnimationFrame(function () {
          splitRaf = 0;
          renderMonitors();
        });
      }
    });

    function endSplitDrag() {
      if (!splitDragging) return;
      splitDragging = false;
      el.workspaceSplitter.classList.remove('is-dragging');
      document.body.classList.remove('is-resizing-split');
      state.splitPct = Number(splitCurPct.toFixed(2));
      state.layout = splitCurPct <= 40 ? 'wide-monitors' : 'standard';
      persistState();
      applyLayout();
    }

    el.workspaceSplitter.addEventListener('pointerup', endSplitDrag);
    el.workspaceSplitter.addEventListener('pointercancel', endSplitDrag);

    el.workspaceSplitter.addEventListener('dblclick', function () {
      state.layout = 'standard';
      state.splitPct = 46;
      persistState();
      applyLayout();
    });
  }

  document.querySelectorAll('[data-book-picker-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      setBookPickerView(b.getAttribute('data-book-picker-view'), true);
    });
  });

  if (el.verseFontSizeSlider) {
    el.verseFontSizeSlider.addEventListener('input', function () {
      state.verseFontSize = parseInt(el.verseFontSizeSlider.value, 10) || 14;
      persistState();
      applyVerseFontSize();
    });
  }

  if (el.showVerseFontButtonsToggle) {
    el.showVerseFontButtonsToggle.addEventListener('change', function () {
      state.showVerseFontButtons = el.showVerseFontButtonsToggle.checked;
      persistState();
      applyVerseFontButtonsVisibility();
    });
  }

  function stepVerseFontSize(delta) {
    var cur = Math.min(24, Math.max(12, Number(state.verseFontSize) || 14));
    var next = Math.min(24, Math.max(12, cur + delta));
    if (next === cur) return;
    state.verseFontSize = next;
    persistState();
    applyVerseFontSize();
  }

  if (el.verseFontIncBtn) {
    el.verseFontIncBtn.addEventListener('click', function () { stepVerseFontSize(2); });
  }
  if (el.verseFontDecBtn) {
    el.verseFontDecBtn.addEventListener('click', function () { stepVerseFontSize(-2); });
  }

  document.querySelectorAll('[data-uizoom]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.uiZoom = Number(b.getAttribute('data-uizoom')) || 1.1;
      persistState();
      applyUiZoom();
    });
  });

  document.querySelectorAll('[data-transition]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.transitionMs = Number(b.getAttribute('data-transition'));
      persistState();
      applyBehaviorControls();
      pushThemeToProjector();
    });
  });

  if (el.projectorScreenSelect) {
    el.projectorScreenSelect.addEventListener('change', function () {
      state.projectorScreenMode = el.projectorScreenSelect.value || 'auto';
      persistState();
      el.projectorScreenSelect.blur();
    });
  }

  if (el.refreshScreensBtn) {
    el.refreshScreensBtn.addEventListener('click', function () {
      refreshNativeScreens();
      el.refreshScreensBtn.classList.remove('is-spinning');
      void el.refreshScreensBtn.offsetWidth;
      el.refreshScreensBtn.classList.add('is-spinning');
      window.setTimeout(function () {
        if (el.refreshScreensBtn) el.refreshScreensBtn.classList.remove('is-spinning');
      }, 500);
    });
  }

  window.addEventListener('pywebviewready', refreshNativeScreens);

  document.querySelectorAll('[data-settings-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-settings-tab');
      recordingHotkeyAction = null;
      document.querySelectorAll('[data-settings-tab]').forEach(function (b) { b.classList.remove('active'); });
      document.querySelectorAll('.settings-pane').forEach(function (p) { p.classList.remove('active'); });
      btn.classList.add('active');
      var pane = document.getElementById('settings-tab-' + target);
      if (pane) pane.classList.add('active');
      if (target === 'shortcuts') renderHotkeysConfig();
    });
  });

  document.querySelectorAll('[data-arrow-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.arrowMode = btn.getAttribute('data-arrow-mode') || 'both';
      persistState();
      applyBehaviorControls();
      pushHotkeysToProjector();
    });
  });

  if (el.resetHotkeysBtn) {
    el.resetHotkeysBtn.addEventListener('click', function () {
      recordingHotkeyAction = null;
      state.hotkeys = Object.assign({}, Store.DEFAULT_HOTKEYS);
      state.arrowMode = 'both';
      persistState();
      renderHotkeysConfig();
      applyBehaviorControls();
      pushHotkeysToProjector();
      showToast(t('toast.hotkeysReset'), 'success');
    });
  }

  if (el.exportConfigBtn) {
    el.exportConfigBtn.addEventListener('click', function () {
      var payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        uiTheme: state.uiTheme,
        uiLang: state.uiLang,
        layout: state.layout,
        splitPct: state.splitPct != null ? Number(state.splitPct) : null,
        bookPickerView: state.bookPickerView,
        verseFontSize: state.verseFontSize,
        showVerseFontButtons: state.showVerseFontButtons,
        uiZoom: state.uiZoom,
        arrowMode: state.arrowMode,
        hotkeys: state.hotkeys,
        projectorScreenMode: state.projectorScreenMode,
        projectorAutoOpen: !!state.projectorAutoOpen,
        overlayLayout: state.overlayLayout || 'lower-third',
        overlayLanEnabled: !!state.overlayLanEnabled,
        overlayLanIp: state.overlayLanIp || '',
        stageScreenMode: state.stageScreenMode || 'auto',
        stageShowNext: state.stageShowNext !== false,
        stageShowClock: state.stageShowClock !== false,
        activeModuleId: state.activeModuleId || null,
        secondaryModuleId: state.secondaryModuleId || null,
        lastSecondaryModuleId: state.lastSecondaryModuleId || null,
        moduleOverrides: state.moduleOverrides,
        theme: Object.assign({}, state.theme, { bgImageDataUrl: null }),
        pinned: state.pinned
      };
      var jsonStr = JSON.stringify(payload, null, 2);
      var api = getNativeApi();
      if (api && typeof api.save_json_file === 'function') {
        api.save_json_file('bible-plus-config.json', jsonStr).then(function (res) {
          if (res && res.saved) showToast(t('toast.configExported'), 'success');
        }).catch(function () {
          showToast(t('toast.configSaveError'), 'error');
        });
        return;
      }
      var blob = new Blob([jsonStr], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'bible-plus-config.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 500);
      showToast(t('toast.configExported'), 'success');
    });
  }

  if (el.importConfigBtn && el.importConfigInput) {
    el.importConfigBtn.addEventListener('click', function () {
      el.importConfigInput.click();
    });
    el.importConfigInput.addEventListener('change', function () {
      var file = el.importConfigInput.files && el.importConfigInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var cfg = JSON.parse(String(reader.result || '{}'));
          if (cfg.uiTheme) state.uiTheme = cfg.uiTheme;
          if (cfg.uiLang === 'uk' || cfg.uiLang === 'en') state.uiLang = cfg.uiLang;
          if (cfg.layout) state.layout = cfg.layout;
          if (cfg.splitPct != null && !isNaN(Number(cfg.splitPct))) state.splitPct = Number(cfg.splitPct);
          else if (cfg.layout) state.splitPct = null;
          if (cfg.bookPickerView === 'list' || cfg.bookPickerView === 'tiles') state.bookPickerView = cfg.bookPickerView;
          if (cfg.verseFontSize != null) state.verseFontSize = Number(cfg.verseFontSize) || 14;
          else if (cfg.uiFontSize) state.verseFontSize = cfg.uiFontSize === 'compact' ? 12 : (cfg.uiFontSize === 'large' ? 16 : 14);
          if (typeof cfg.showVerseFontButtons === 'boolean') state.showVerseFontButtons = cfg.showVerseFontButtons;
          if (cfg.uiZoom != null) state.uiZoom = Number(cfg.uiZoom) || 1.1;
          if (cfg.arrowMode) state.arrowMode = cfg.arrowMode;
          if (cfg.hotkeys && typeof cfg.hotkeys === 'object') state.hotkeys = Object.assign({}, Store.DEFAULT_HOTKEYS, cfg.hotkeys);
          if (cfg.projectorScreenMode) state.projectorScreenMode = cfg.projectorScreenMode;
          if (typeof cfg.projectorAutoOpen === 'boolean') state.projectorAutoOpen = cfg.projectorAutoOpen;
          if (cfg.overlayLayout === 'fullscreen' || cfg.overlayLayout === 'lower-third') state.overlayLayout = cfg.overlayLayout;
          if (typeof cfg.overlayLanEnabled === 'boolean') state.overlayLanEnabled = cfg.overlayLanEnabled;
          if (typeof cfg.overlayLanIp === 'string') state.overlayLanIp = cfg.overlayLanIp;
          if (cfg.stageScreenMode) state.stageScreenMode = cfg.stageScreenMode;
          if (typeof cfg.stageShowNext === 'boolean') state.stageShowNext = cfg.stageShowNext;
          if (typeof cfg.stageShowClock === 'boolean') state.stageShowClock = cfg.stageShowClock;
          if (cfg.activeModuleId && state.modules.some(function (m) { return m.id === cfg.activeModuleId; })) {
            state.activeModuleId = cfg.activeModuleId;
          }
          if (cfg.lastSecondaryModuleId !== undefined) {
            state.lastSecondaryModuleId = (cfg.lastSecondaryModuleId && state.modules.some(function (m) { return m.id === cfg.lastSecondaryModuleId; }))
              ? cfg.lastSecondaryModuleId
              : null;
          }
          if (cfg.secondaryModuleId !== undefined) {
            var nextSec = cfg.secondaryModuleId || null;
            if (nextSec && (nextSec === state.activeModuleId || !state.modules.some(function (m) { return m.id === nextSec; }))) {
              nextSec = null;
            }
            state.secondaryModuleId = nextSec;
          }
          if (cfg.moduleOverrides && typeof cfg.moduleOverrides === 'object') state.moduleOverrides = cfg.moduleOverrides;
          if (cfg.theme && typeof cfg.theme === 'object') {
            state.theme = Store.normalizeTheme(Object.assign({}, cfg.theme, { bgImageDataUrl: state.theme.bgImageDataUrl || null }));
          }
          if (Array.isArray(cfg.pinned)) state.pinned = cfg.pinned.slice(0, MAX_PINNED);
          else if (Array.isArray(cfg.playlist)) state.pinned = cfg.playlist.slice(0, MAX_PINNED);
          persistState();
          setBookPickerView(state.bookPickerView, false);
          applyUiTheme();
          applyVerseFontSize();
          applyVerseFontButtonsVisibility();
          applyUiZoom();
          applyBehaviorControls();
          applyLayout();
          renderModuleSelect();
          renderAppearanceControls();
          applyUiLang();
          pushThemeToProjector();
          pushHotkeysToProjector();
          ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
            refreshPreviewInActivePair();
            renderModuleSelect();
            renderMonitors();
          });
          showToast(t('toast.configImported'), 'success');
        } catch (err) {
          showToast(t('toast.configReadError'), 'error');
        }
      };
      reader.readAsText(file, 'utf-8');
      el.importConfigInput.value = '';
    });
  }

  if (el.projectorAutoOpenToggle) {
    el.projectorAutoOpenToggle.addEventListener('change', function () {
      state.projectorAutoOpen = !!el.projectorAutoOpenToggle.checked;
      persistState();
    });
  }

  document.querySelectorAll('[data-overlay-layout]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var layout = btn.getAttribute('data-overlay-layout') === 'fullscreen' ? 'fullscreen' : 'lower-third';
      state.overlayLayout = layout;
      persistState();
      renderOverlayControls();
      pushOverlayStateToServer({ overlay: { layout: layout } });
    });
  });

  if (el.copyOverlayUrlBtn) {
    el.copyOverlayUrlBtn.addEventListener('click', function () {
      var url = (el.overlayUrlInput && el.overlayUrlInput.value) || getOverlayUrl();
      copyPlainText(url, t('screen.urlCopied'));
    });
  }

  if (el.testOverlayBtn) {
    el.testOverlayBtn.addEventListener('click', function () {
      if (isDemoMode()) {
        if (overlayWindow && !overlayWindow.closed) {
          overlayWindow.focus();
          sync.addTargetWindow('overlay', overlayWindow);
          sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
          return;
        }
        overlayWindow = window.open(
          getDemoAssetPath('overlay.html?preview=1'),
          'churchBibleOverlay',
          'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
        );
        if (!overlayWindow) {
          showToast(t('toast.popupBlocked'), 'error');
          return;
        }
        sync.addTargetWindow('overlay', overlayWindow);
        window.setTimeout(function () {
          sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
        }, 350);
        window.setTimeout(function () {
          sync.send({ type: 'BROADCAST_SNAPSHOT', snapshot: buildFullBroadcastSnapshot(), uiLang: state.uiLang });
        }, 900);
        return;
      }
      var baseUrl = (el.overlayUrlInput && el.overlayUrlInput.value) || getOverlayUrl();
      var previewUrl = baseUrl + (baseUrl.indexOf('?') === -1 ? '?preview=1' : '&preview=1');
      var api = getNativeApi();
      if (api && typeof api.open_overlay_preview === 'function') {
        api.open_overlay_preview(previewUrl).catch(function () {
          window.open(previewUrl, '_blank', 'noopener');
        });
      } else {
        window.open(previewUrl, '_blank', 'noopener');
      }
    });
  }

  if (el.overlayLanToggle) {
    el.overlayLanToggle.addEventListener('change', function () {
      if (isDemoMode()) {
        el.overlayLanToggle.checked = false;
        state.overlayLanEnabled = false;
        showToast(t('demo.desktopOnly'));
        return;
      }
      var desired = !!el.overlayLanToggle.checked;
      state.overlayLanEnabled = desired;
      persistState();
      fetch('/api/overlay-server', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: desired })
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (res) {
          if (!res) throw new Error('overlay-server');
          state.overlayServerStatus = res;
          if (desired && !res.lanEnabled) {
            state.overlayLanEnabled = false;
            persistState();
            showToast(t('screen.lanError'), 'error');
          }
          renderOverlayControls();
        })
        .catch(function () {
          state.overlayLanEnabled = !desired;
          persistState();
          renderOverlayControls();
          showToast(t('screen.lanError'), 'error');
        });
    });
  }

  if (el.overlayLanIpSelect) {
    el.overlayLanIpSelect.addEventListener('change', function () {
      state.overlayLanIp = el.overlayLanIpSelect.value || '';
      persistState();
      renderOverlayControls();
    });
  }

  if (el.openStageBtn) {
    el.openStageBtn.addEventListener('click', openStage);
  }
  if (el.closeStageBtn) {
    el.closeStageBtn.addEventListener('click', closeStage);
  }
  if (el.stageScreenSelect) {
    el.stageScreenSelect.addEventListener('change', function () {
      state.stageScreenMode = el.stageScreenSelect.value || 'auto';
      persistState();
      el.stageScreenSelect.blur();
    });
  }
  if (el.copyStageUrlBtn) {
    el.copyStageUrlBtn.addEventListener('click', function () {
      var url = (el.stageUrlInput && el.stageUrlInput.value) || getStageUrl();
      copyPlainText(url, t('screen.urlCopied'));
    });
  }
  if (el.stageShowNextToggle) {
    el.stageShowNextToggle.addEventListener('change', function () {
      state.stageShowNext = !!el.stageShowNextToggle.checked;
      persistState();
      pushOverlayStateToServer({ stage: { showNext: state.stageShowNext, showClock: state.stageShowClock !== false } });
    });
  }
  if (el.stageShowClockToggle) {
    el.stageShowClockToggle.addEventListener('change', function () {
      state.stageShowClock = !!el.stageShowClockToggle.checked;
      persistState();
      pushOverlayStateToServer({ stage: { showNext: state.stageShowNext !== false, showClock: state.stageShowClock } });
    });
  }

  if (el.tabOpenProjectorBtn) {
    el.tabOpenProjectorBtn.addEventListener('click', openProjector);
  }
  if (el.closeProjectorBtn) {
    el.closeProjectorBtn.addEventListener('click', closeProjector);
  }
  el.sendLiveBtn.addEventListener('click', handleSendLiveTrigger);
  el.prevVerseBtn.addEventListener('click', function () { stepLive(-1); });
  el.nextVerseBtn.addEventListener('click', function () { stepLive(1); });
  el.toggleBlackBtn.addEventListener('click', toggleBlack);
  el.toggleClearBtn.addEventListener('click', toggleClear);

  if (el.unpinAllBtn) {
    el.unpinAllBtn.addEventListener('click', function () {
      if (state.pinned.length === 0) return;
      for (var i = state.pinned.length - 1; i >= 0; i--) {
        ensureSlideInHistory(state.pinned[i]);
      }
      state.pinned = [];
      persistState();
      renderHistory();
      updateVersesSelection(false);
    });
  }

  el.clearHistoryBtn.addEventListener('click', function () {
    state.history = state.history.filter(function (h) { return isSlidePinned(h); });
    persistState();
    renderHistory();
  });

  el.openBookPickerBtn.addEventListener('click', function () {
    if (bookPickerOpen) closeBookPicker();
    else openBookPicker();
  });

  if (el.closeBookPickerBtn) {
    el.closeBookPickerBtn.addEventListener('click', closeBookPicker);
  }

  if (el.bookPickerViewSwitch) {
    el.bookPickerViewSwitch.querySelectorAll('[data-picker-view-btn]').forEach(function (btn) {
      btn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        setBookPickerView(btn.getAttribute('data-picker-view-btn'), true);
      });
    });
  }

  if (el.bookPickerFilterClear) {
    el.bookPickerFilterClear.addEventListener('click', function (evt) {
      evt.stopPropagation();
      bookPickerFilter = '';
      applyBookPickerFilter();
    });
  }

  if (el.prevChapterBtn) {
    el.prevChapterBtn.addEventListener('click', function () { stepChapter(-1); });
  }
  if (el.nextChapterBtn) {
    el.nextChapterBtn.addEventListener('click', function () { stepChapter(1); });
  }

  el.bookPickerOverlay.addEventListener('mousemove', function (evt) {
    if (bookPickerOpen && pickerAwaitMouseMove) {
      if (!pickerOpenPoint) {
        pickerOpenPoint = { x: evt.clientX, y: evt.clientY };
      } else if (Math.hypot(evt.clientX - pickerOpenPoint.x, evt.clientY - pickerOpenPoint.y) >= 8) {
        pickerAwaitMouseMove = false;
      }
    }
    var now = Date.now();
    mouseHistory.push({ x: evt.clientX, y: evt.clientY, t: now });
    while (mouseHistory.length > 5 || (mouseHistory.length > 0 && now - mouseHistory[0].t > 260)) {
      mouseHistory.shift();
    }
  });

  el.bookPickerOverlay.addEventListener('click', function (evt) {
    if (evt.target === el.bookPickerOverlay) {
      closeBookPicker();
    }
  });

  el.chaptersFlyout.addEventListener('mouseenter', clearFlyoutHideTimer);
  el.chaptersFlyout.addEventListener('mouseleave', scheduleFlyoutHide);

  el.historyList.addEventListener('scroll', hideContextMenu);
  if (el.versesList) el.versesList.addEventListener('scroll', hideContextMenu);

  if (el.moduleDropdown) {
    el.moduleDropdown.addEventListener('click', function (evt) {
      evt.stopPropagation();
    });
  }

  if (el.modulePickerBtn) {
    el.modulePickerBtn.addEventListener('click', function (evt) {
      evt.stopPropagation();
      if (moduleDropdownOpen) closeModuleDropdown();
      else openModuleDropdown();
    });
  }

  // CONFIRMATION DIALOG
  var confirmCallback = null;

  function closeConfirmDialog() {
    confirmCallback = null;
    if (el.confirmModal) el.confirmModal.classList.add('hidden');
  }

  function openConfirmDialog(opts) {
    if (!el.confirmModal) {
      if (opts && typeof opts.onConfirm === 'function') opts.onConfirm();
      return;
    }
    confirmCallback = (opts && typeof opts.onConfirm === 'function') ? opts.onConfirm : null;
    if (el.confirmModalTitle) el.confirmModalTitle.textContent = (opts && opts.title) || t('confirm.deleteModTitle');
    if (el.confirmModalMessage) el.confirmModalMessage.textContent = (opts && opts.message) || '';
    if (el.confirmModalOkBtn) el.confirmModalOkBtn.textContent = (opts && opts.confirmLabel) || t('confirm.deleteBtn');
    el.confirmModal.classList.remove('hidden');
    if (el.confirmModalCancelBtn) el.confirmModalCancelBtn.focus();
  }

  if (el.closeConfirmModalBtn) el.closeConfirmModalBtn.addEventListener('click', closeConfirmDialog);
  if (el.confirmModalCancelBtn) el.confirmModalCancelBtn.addEventListener('click', closeConfirmDialog);
  if (el.confirmModal) {
    el.confirmModal.addEventListener('click', function (evt) {
      if (evt.target === el.confirmModal) closeConfirmDialog();
    });
  }
  if (el.confirmModalOkBtn) {
    el.confirmModalOkBtn.addEventListener('click', function () {
      var cb = confirmCallback;
      closeConfirmDialog();
      if (cb) cb();
    });
  }

  // ADD TRANSLATIONS MODAL (Local Import + Online Catalog)
  var addTrQueue = [];
  var addTrCurrentPreview = null;
  var addTrCurrentFile = null;
  var catalogCache = null;
  var catalogInstallJobs = Object.create(null);
  var catalogPollTimer = null;

  function applyImportedModuleToState(mod, makeActive) {
    var existingIdx = state.modules.findIndex(function (m) { return m.id === mod.id; });
    if (existingIdx !== -1) state.modules[existingIdx] = mod;
    else state.modules.push(mod);

    if (mod.shortName) {
      state.moduleOverrides = state.moduleOverrides || {};
      state.moduleOverrides[mod.id] = Object.assign({}, state.moduleOverrides[mod.id], { shortName: mod.shortName, hidden: false });
    }
    if (makeActive) state.activeModuleId = mod.id;
    persistState();
    renderModuleSelect();
    renderModulesManageList();
    return ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
      var activeMod = getActiveModule();
      if (activeMod && Array.isArray(activeMod.books) && !Parser.findBookInModule(activeMod, state.activeBookId) && activeMod.books.length > 0) {
        state.activeBookId = activeMod.books[0].id;
        var chs = Object.keys(activeMod.books[0].chapters || {}).map(Number).sort(function (a, b) { return a - b; });
        state.activeChapter = chs[0] || 1;
      }
      refreshPreviewInActivePair();
      renderModuleSelect();
      renderAppearanceControls();
      updateBookPickerButton();
      renderVersesList(false, true);
      renderMonitors();
    });
  }

  function resetAddTrLocalPreview() {
    addTrQueue = [];
    addTrCurrentPreview = null;
    addTrCurrentFile = null;
    if (el.addTrPreviewCard) el.addTrPreviewCard.classList.add('hidden');
    if (el.addTrDropzone) el.addTrDropzone.classList.remove('hidden');
    if (el.addTrFileInput) el.addTrFileInput.value = '';
  }

  function openAddTranslationsModal(tabName) {
    if (!el.addTranslationsModal) return;
    hideContextMenu();
    hideRefDropdown();
    hideTextDropdown();
    closeBookPicker();
    el.addTranslationsModal.classList.remove('hidden');
    activateAddTrTab(tabName || 'local');
  }

  function closeAddTranslationsModal() {
    if (!el.addTranslationsModal) return;
    el.addTranslationsModal.classList.add('hidden');
    resetAddTrLocalPreview();
  }

  function activateAddTrTab(tabName) {
    var target = tabName === 'online' ? 'online' : 'local';
    document.querySelectorAll('.add-tr-tab').forEach(function (btn) {
      var active = btn.getAttribute('data-add-tr-tab') === target;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.add-tr-pane').forEach(function (pane) {
      pane.classList.toggle('active', pane.id === 'add-tr-pane-' + target);
    });
    if (target === 'online') {
      loadOnlineCatalog(false);
    }
  }

  function showPreviewForFile(file, opts) {
    addTrCurrentFile = file;
    var stripMarkup = opts ? opts.stripMarkup : (el.addTrStripMarkupCheck ? el.addTrStripMarkupCheck.checked : true);
    var canonicalOnly = opts ? opts.canonicalOnly : (el.addTrCanonicalCheck ? el.addTrCanonicalCheck.checked : true);

    if (el.addTrCommitBtn) el.addTrCommitBtn.disabled = true;
    Store.previewLocalFile(file, { stripMarkup: stripMarkup, canonicalOnly: canonicalOnly })
      .then(function (prev) {
        addTrCurrentPreview = prev;
        if (el.addTrDropzone) el.addTrDropzone.classList.add('hidden');
        if (el.addTrPreviewCard) el.addTrPreviewCard.classList.remove('hidden');
        if (el.addTrFormatBadge) el.addTrFormatBadge.textContent = formatModBadgeLabel(prev.format);
        if (el.addTrStatsText) {
          el.addTrStatsText.textContent = t('addTr.statsSummary', {
            b: prev.booksCount,
            v: prev.versesCount.toLocaleString()
          });
        }

        if (el.addTrBatchCounter) {
          if (addTrQueue.length > 0) {
            var total = addTrQueue.length + 1;
            el.addTrBatchCounter.textContent = t('addTr.batchCounter', { i: 1, total: total });
            el.addTrBatchCounter.classList.remove('hidden');
          } else {
            el.addTrBatchCounter.classList.add('hidden');
          }
        }
        if (el.addTrImportAllBtn) {
          if (addTrQueue.length > 0) {
            el.addTrImportAllBtn.textContent = t('addTr.importAll', { n: addTrQueue.length + 1 });
            el.addTrImportAllBtn.classList.remove('hidden');
          } else {
            el.addTrImportAllBtn.classList.add('hidden');
          }
        }

        var warns = [];
        if (prev.skippedBooks > 0) warns.push(t('addTr.skipWarn', { n: prev.skippedBooks }));
        if (prev.conflict) warns.push(t('addTr.conflictWarn'));
        if (el.addTrSkipWarn) {
          if (warns.length > 0) {
            el.addTrSkipWarn.textContent = warns.join(' ');
            el.addTrSkipWarn.classList.remove('hidden');
          } else {
            el.addTrSkipWarn.classList.add('hidden');
          }
        }

        if (el.addTrSampleRef) el.addTrSampleRef.textContent = (prev.sampleVerse && prev.sampleVerse.reference) || '';
        if (el.addTrSampleText) el.addTrSampleText.textContent = (prev.sampleVerse && prev.sampleVerse.text) || '';
        if (el.addTrNameInput) el.addTrNameInput.value = prev.name || '';
        if (el.addTrShortInput) el.addTrShortInput.value = prev.shortName || '';
        if (el.addTrLangSelect) {
          var langVal = ['uk', 'ru', 'en', 'pl', 'de'].indexOf(prev.language) !== -1 ? prev.language : 'other';
          el.addTrLangSelect.value = langVal;
        }
        if (el.addTrCommitBtn) el.addTrCommitBtn.disabled = false;
      })
      .catch(function (err) {
        showToast((err && err.message) || t('toast.moduleImportError'), 'error');
        if (addTrQueue.length > 0) {
          var next = addTrQueue.shift();
          showPreviewForFile(next);
        } else {
          resetAddTrLocalPreview();
        }
      });
  }

  function handleSelectedFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (files.length === 0) return;
    addTrQueue = files.slice(1);
    showPreviewForFile(files[0]);
  }

  function loadOnlineCatalog(forceRefresh) {
    if (!el.catalogList) return;
    if (catalogCache && !forceRefresh) {
      renderOnlineCatalog();
      return;
    }
    el.catalogList.innerHTML = '<div class="empty-state">' + escapeHtml(t('addTr.catalogLoading')) + '</div>';
    Store.fetchOnlineCatalog(!!forceRefresh)
      .then(function (data) {
        catalogCache = (data && Array.isArray(data.translations)) ? data.translations : [];
        populateCatalogLangFilter();
        renderOnlineCatalog();
      })
      .catch(function () {
        if (el.catalogList) {
          el.catalogList.innerHTML = '<div class="empty-state">' + escapeHtml(t('addTr.catalogOffline')) + '</div>';
        }
      });
  }

  function formatCatalogLangLabel(code, rawLabel) {
    var isUk = state.uiLang !== 'en';
    var mapUk = {
      uk: 'Українська', ru: 'Російська', en: 'Англійська', pl: 'Польська',
      de: 'Німецька', fr: 'Французька', es: 'Іспанська', ro: 'Румунська',
      cs: 'Чеська', he: 'Іврит', el: 'Грецька'
    };
    var mapEn = {
      uk: 'Ukrainian', ru: 'Russian', en: 'English', pl: 'Polish',
      de: 'German', fr: 'French', es: 'Spanish', ro: 'Romanian',
      cs: 'Czech', he: 'Hebrew', el: 'Greek'
    };
    var map = isUk ? mapUk : mapEn;
    if (map[code]) return map[code];
    var clean = String(rawLabel || code || '')
      .replace(/\s*\/\s*Церковнослав[^\s,]*(?:\s+[^\s,]+)?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return code;
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function populateCatalogLangFilter() {
    if (!el.catalogLangFilter || !catalogCache) return;
    var prevVal = el.catalogLangFilter.value;
    var langsMap = Object.create(null);
    catalogCache.forEach(function (tr) {
      var code = tr.normLanguage || tr.language || 'other';
      if (!langsMap[code]) {
        langsMap[code] = formatCatalogLangLabel(code, tr.languageName || code);
      }
    });
    var priority = ['uk', 'ru', 'en', 'pl', 'de'];
    var keys = Object.keys(langsMap).sort(function (a, b) {
      var ia = priority.indexOf(a);
      var ib = priority.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(langsMap[a]).localeCompare(String(langsMap[b]));
    });
    var html = '<option value="all">' + escapeHtml(t('addTr.catalogAllLangs')) + '</option>';
    keys.forEach(function (code) {
      html += '<option value="' + escapeHtml(code) + '">' + escapeHtml(langsMap[code]) + '</option>';
    });
    el.catalogLangFilter.innerHTML = html;
    if (prevVal && (prevVal === 'all' || langsMap[prevVal])) {
      el.catalogLangFilter.value = prevVal;
    } else if (langsMap.uk) {
      el.catalogLangFilter.value = 'uk';
    } else {
      el.catalogLangFilter.value = 'all';
    }
  }

  function renderOnlineCatalog() {
    if (!el.catalogList || !catalogCache) return;
    var langFilter = el.catalogLangFilter ? el.catalogLangFilter.value : 'all';
    var q = (el.catalogSearchInput ? el.catalogSearchInput.value : '').trim().toLowerCase();
    var installedOnly = !!(el.catalogInstalledOnly && el.catalogInstalledOnly.checked);

    var installedByOnlineId = Object.create(null);
    state.modules.forEach(function (m) {
      if (m.onlineSourceId) installedByOnlineId[m.onlineSourceId] = m.id;
    });

    var installedCount = 0;
    catalogCache.forEach(function (tr) {
      if (installedByOnlineId[tr.id]) installedCount++;
    });
    if (el.catalogInstalledLabel) {
      el.catalogInstalledLabel.textContent = installedCount > 0
        ? (t('addTr.installedOnly') + ' (' + installedCount + ')')
        : t('addTr.installedOnly');
    }

    var filtered = catalogCache.filter(function (tr) {
      if (installedOnly) {
        if (!installedByOnlineId[tr.id]) return false;
      } else if (langFilter !== 'all' && (tr.normLanguage || tr.language) !== langFilter) {
        return false;
      }
      if (q) {
        var hay = (tr.name + ' ' + tr.englishName + ' ' + tr.id + ' ' + tr.languageName).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).slice(0, 120);

    if (filtered.length === 0) {
      el.catalogList.innerHTML = '<div class="empty-state">' + escapeHtml(t('addTr.catalogEmpty')) + '</div>';
      return;
    }

    el.catalogList.innerHTML = filtered.map(function (tr) {
      var instModId = installedByOnlineId[tr.id] || '';
      var job = catalogInstallJobs[tr.id];
      var actionHtml = '';
      if (job && (job.status === 'downloading' || job.status === 'converting')) {
        var pct = Math.max(0, Math.min(100, Number(job.progress) || 0));
        actionHtml = '<div class="catalog-progress-wrap">' +
          '<div class="catalog-progress-bar"><div class="catalog-progress-fill" style="width:' + pct + '%"></div></div>' +
          '<span class="catalog-progress-pct">' + pct + '%</span>' +
          '</div>';
      } else if (instModId) {
        actionHtml = '<span class="module-badge custom">' + escapeHtml(t('addTr.installedBadge')) + '</span>' +
          '<button type="button" class="btn btn-ghost btn-xs act-cat-uninstall" data-mod-id="' + escapeHtml(instModId) + '">' + escapeHtml(t('addTr.uninstallBtn')) + '</button>';
      } else {
        actionHtml = '<button type="button" class="btn btn-secondary btn-xs act-cat-install" data-tid="' + escapeHtml(tr.id) + '">' + escapeHtml(t('addTr.installBtn')) + '</button>';
      }
      var sub = [tr.shortName, tr.languageName].filter(Boolean).join(' • ');
      return '<div class="catalog-row">' +
        '<div class="catalog-row-info">' +
        '<div class="catalog-row-name">' + escapeHtml(tr.name) + '</div>' +
        '<div class="catalog-row-meta">' + escapeHtml(sub) + '</div>' +
        '</div>' +
        '<div class="catalog-row-actions">' + actionHtml + '</div>' +
        '</div>';
    }).join('');

    el.catalogList.querySelectorAll('.act-cat-install').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tid = btn.getAttribute('data-tid');
        startCatalogInstall(tid);
      });
    });

    el.catalogList.querySelectorAll('.act-cat-uninstall').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var modId = btn.getAttribute('data-mod-id');
        if (state.modules.length <= 1) {
          showToast(t('toast.keepOneTranslation'));
          return;
        }
        var modObj = state.modules.find(function (m) { return m.id === modId; });
        var modName = (modObj && modObj.name) || modId;
        openConfirmDialog({
          title: t('confirm.deleteModTitle'),
          message: t('confirm.deleteModBody', { name: modName }),
          confirmLabel: t('confirm.deleteBtn'),
          onConfirm: function () {
            Store.deleteModule(modId).then(function () {
              state.modules = state.modules.filter(function (m) { return m.id !== modId; });
              if (state.activeModuleId === modId && state.modules.length > 0) state.activeModuleId = state.modules[0].id;
              if (state.secondaryModuleId === modId) state.secondaryModuleId = null;
              persistState();
              renderModuleSelect();
              renderModulesManageList();
              renderOnlineCatalog();
              ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
                refreshPreviewInActivePair();
                renderMonitors();
                renderVersesList(false, true);
              });
              showToast(t('toast.moduleRemoved'));
            }).catch(function (err) {
              showToast((err && err.message) || t('toast.moduleImportError'), 'error');
            });
          }
        });
      });
    });
  }

  function pollCatalogJobs() {
    var activeIds = Object.keys(catalogInstallJobs).filter(function (tid) {
      var j = catalogInstallJobs[tid];
      return j && (j.status === 'downloading' || j.status === 'converting');
    });
    if (activeIds.length === 0) {
      if (catalogPollTimer) {
        clearInterval(catalogPollTimer);
        catalogPollTimer = null;
      }
      return;
    }
    activeIds.forEach(function (tid) {
      var job = catalogInstallJobs[tid];
      Store.getOnlineInstallStatus(job.jobId).then(function (status) {
        catalogInstallJobs[tid] = status;
        if (status.status === 'done' && status.module) {
          applyImportedModuleToState(status.module, false).then(function () {
            renderOnlineCatalog();
            showToast(t('toast.moduleImported', { name: status.module.name }), 'success');
          });
        } else if (status.status === 'error') {
          showToast(status.error || t('toast.moduleImportError'), 'error');
          renderOnlineCatalog();
        } else {
          renderOnlineCatalog();
        }
      }).catch(function () {});
    });
  }

  function startCatalogInstall(tid) {
    Store.startOnlineInstall(tid).then(function (res) {
      catalogInstallJobs[tid] = { jobId: res.jobId, status: 'downloading', progress: 3 };
      renderOnlineCatalog();
      if (!catalogPollTimer) {
        catalogPollTimer = setInterval(pollCatalogJobs, 450);
      }
    }).catch(function (err) {
      showToast((err && err.message) || t('toast.moduleImportError'), 'error');
    });
  }

  if (el.importModuleBtn) {
    el.importModuleBtn.addEventListener('click', function () {
      if (isDemoMode()) {
        showToast(t('demo.desktopOnly'));
        return;
      }
      openAddTranslationsModal('local');
    });
  }
  if (el.openBiblesFolderBtn) {
    el.openBiblesFolderBtn.addEventListener('click', function () {
      if (isDemoMode()) {
        showToast(t('demo.desktopOnly'));
        return;
      }
      Store.openBiblesFolder().catch(function () {});
    });
  }
  if (el.addTrOpenFolderBtn) {
    el.addTrOpenFolderBtn.addEventListener('click', function () {
      if (isDemoMode()) {
        showToast(t('demo.desktopOnly'));
        return;
      }
      Store.openBiblesFolder().catch(function () {});
    });
  }
  if (el.rescanModulesBtn) {
    el.rescanModulesBtn.addEventListener('click', function () {
      if (isDemoMode()) {
        showToast(t('demo.desktopOnly'));
        return;
      }
      var currentOrder = state.modules.map(function (m) { return m.id; });
      pendingReorderPromise
        .then(function () { return Store.rescanModules(currentOrder); })
        .then(function (res) {
          state.modules = (res && res.modules) || [];
          if (state.modules.length > 0 && !state.modules.some(function (m) { return m.id === state.activeModuleId; })) {
            state.activeModuleId = state.modules[0].id;
          }
          renderModuleSelect();
          renderModulesManageList();
          showToast(t('toast.modulesRescanned'));
          ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
            refreshPreviewInActivePair();
            renderMonitors();
            renderVersesList(false, true);
          });
        });
    });
  }
  if (el.closeAddTrModalBtn) {
    el.closeAddTrModalBtn.addEventListener('click', closeAddTranslationsModal);
  }
  if (el.addTranslationsModal) {
    el.addTranslationsModal.addEventListener('click', function (evt) {
      if (evt.target === el.addTranslationsModal) closeAddTranslationsModal();
    });
  }
  document.querySelectorAll('.add-tr-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      activateAddTrTab(btn.getAttribute('data-add-tr-tab'));
    });
  });
  if (el.addTrDropzone && el.addTrFileInput) {
    el.addTrDropzone.addEventListener('click', function () { el.addTrFileInput.click(); });
    el.addTrDropzone.addEventListener('keydown', function (evt) {
      if (evt.key === 'Enter' || evt.key === ' ') {
        evt.preventDefault();
        el.addTrFileInput.click();
      }
    });
    el.addTrDropzone.addEventListener('dragover', function (evt) {
      evt.preventDefault();
      el.addTrDropzone.classList.add('drag-over');
    });
    el.addTrDropzone.addEventListener('dragleave', function () {
      el.addTrDropzone.classList.remove('drag-over');
    });
    el.addTrDropzone.addEventListener('drop', function (evt) {
      evt.preventDefault();
      el.addTrDropzone.classList.remove('drag-over');
      if (evt.dataTransfer && evt.dataTransfer.files) {
        handleSelectedFiles(evt.dataTransfer.files);
      }
    });
    el.addTrFileInput.addEventListener('change', function () {
      if (el.addTrFileInput.files) handleSelectedFiles(el.addTrFileInput.files);
    });
  }
  [el.addTrStripMarkupCheck, el.addTrCanonicalCheck].forEach(function (chk) {
    if (!chk) return;
    chk.addEventListener('change', function () {
      if (addTrCurrentFile) showPreviewForFile(addTrCurrentFile);
    });
  });
  if (el.addTrCancelBtn) {
    el.addTrCancelBtn.addEventListener('click', resetAddTrLocalPreview);
  }
  if (el.addTrCommitBtn) {
    el.addTrCommitBtn.addEventListener('click', function () {
      if (!addTrCurrentPreview) return;
      el.addTrCommitBtn.disabled = true;
      Store.commitLocalFile({
        stagingToken: addTrCurrentPreview.stagingToken,
        name: el.addTrNameInput ? el.addTrNameInput.value.trim() : addTrCurrentPreview.name,
        shortName: el.addTrShortInput ? el.addTrShortInput.value.trim() : addTrCurrentPreview.shortName,
        language: el.addTrLangSelect ? el.addTrLangSelect.value : addTrCurrentPreview.language,
        stripMarkup: el.addTrStripMarkupCheck ? el.addTrStripMarkupCheck.checked : true,
        canonicalOnly: el.addTrCanonicalCheck ? el.addTrCanonicalCheck.checked : true,
        overwrite: true
      }).then(function (mod) {
        return applyImportedModuleToState(mod, true).then(function () {
          showToast(t('toast.moduleImported', { name: mod.name }), 'success');
          if (addTrQueue.length > 0) {
            var next = addTrQueue.shift();
            showPreviewForFile(next);
          } else {
            closeAddTranslationsModal();
          }
        });
      }).catch(function (err) {
        if (el.addTrCommitBtn) el.addTrCommitBtn.disabled = false;
        showToast((err && err.message) || t('toast.moduleImportError'), 'error');
      });
    });
  }
  if (el.addTrImportAllBtn) {
    el.addTrImportAllBtn.addEventListener('click', function () {
      if (!addTrCurrentPreview) return;
      el.addTrImportAllBtn.disabled = true;
      el.addTrCommitBtn.disabled = true;
      var stripMarkup = el.addTrStripMarkupCheck ? el.addTrStripMarkupCheck.checked : true;
      var canonicalOnly = el.addTrCanonicalCheck ? el.addTrCanonicalCheck.checked : true;
      var remainingFiles = addTrQueue.slice();
      addTrQueue = [];

      var chain = Store.commitLocalFile({
        stagingToken: addTrCurrentPreview.stagingToken,
        name: el.addTrNameInput ? el.addTrNameInput.value.trim() : addTrCurrentPreview.name,
        shortName: el.addTrShortInput ? el.addTrShortInput.value.trim() : addTrCurrentPreview.shortName,
        language: el.addTrLangSelect ? el.addTrLangSelect.value : addTrCurrentPreview.language,
        stripMarkup: stripMarkup,
        canonicalOnly: canonicalOnly,
        overwrite: true
      }).then(function (firstMod) {
        return applyImportedModuleToState(firstMod, true);
      });

      var importedCount = 1;
      remainingFiles.forEach(function (file) {
        chain = chain.then(function () {
          return Store.previewLocalFile(file, { stripMarkup: stripMarkup, canonicalOnly: canonicalOnly })
            .then(function (prev) {
              return Store.commitLocalFile({
                stagingToken: prev.stagingToken,
                name: prev.name,
                shortName: prev.shortName,
                language: prev.language,
                stripMarkup: stripMarkup,
                canonicalOnly: canonicalOnly,
                overwrite: true
              });
            })
            .then(function (mod) {
              importedCount++;
              return applyImportedModuleToState(mod, false);
            });
        });
      });

      chain.then(function () {
        showToast(t('toast.moduleImported', { name: t('addTr.batchImported', { n: importedCount }) }), 'success');
        closeAddTranslationsModal();
      }).catch(function (err) {
        if (el.addTrImportAllBtn) el.addTrImportAllBtn.disabled = false;
        if (el.addTrCommitBtn) el.addTrCommitBtn.disabled = false;
        showToast((err && err.message) || t('toast.moduleImportError'), 'error');
      });
    });
  }
  if (el.catalogLangFilter) el.catalogLangFilter.addEventListener('change', renderOnlineCatalog);
  if (el.catalogSearchInput) el.catalogSearchInput.addEventListener('input', renderOnlineCatalog);
  if (el.catalogInstalledOnly) el.catalogInstalledOnly.addEventListener('change', renderOnlineCatalog);
  if (el.catalogRefreshBtn) {
    el.catalogRefreshBtn.addEventListener('click', function () { loadOnlineCatalog(true); });
  }

  // Tabs
  function getActiveBottomTab() {
    var activeBtn = document.querySelector('.tab-btn.active');
    return activeBtn ? activeBtn.getAttribute('data-tab') : 'history';
  }

  function activateBottomTab(target) {
    if (!target) return;
    var tabContent = document.getElementById('tab-' + target);
    var tabBtn = document.querySelector('.tab-btn[data-tab="' + target + '"]');
    if (!tabContent || !tabBtn) return;
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.remove('active'); });
    document.querySelectorAll('.tab-content').forEach(function (c) { c.classList.remove('active'); });
    tabBtn.classList.add('active');
    tabContent.classList.add('active');
  }

  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      activateBottomTab(btn.getAttribute('data-tab'));
    });
  });

  // Interactive onboarding tour
  function closeTransientPopups() {
    closeSettings();
    closeBookPicker();
    closeModuleDropdown();
    hideContextMenu();
    hideRefDropdown();
    hideTextDropdown();
  }

  function getActiveAppearanceSubtab() {
    var activeBtn = document.querySelector('[data-app-subtab].active');
    return activeBtn ? (activeBtn.getAttribute('data-app-subtab') || 'bg') : 'bg';
  }

  function setActiveAppearanceSubtab(id) {
    var target = id || 'bg';
    document.querySelectorAll('[data-app-subtab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-app-subtab') === target);
    });
    document.querySelectorAll('#tab-appearance .subtab-pane').forEach(function (p) {
      p.classList.toggle('active', p.id === 'app-subtab-' + target);
    });
  }

  if (Tour && typeof Tour.init === 'function') {
    Tour.init({
      getUiZoom: function () { return Number(state.uiZoom) || 1.1; },
      getKeyLabel: function (actionId) {
        var hk = state.hotkeys || Store.DEFAULT_HOTKEYS;
        return formatKeyCode(hk[actionId] || Store.DEFAULT_HOTKEYS[actionId]);
      },
      getArrowsLabel: function () {
        if (state.arrowMode === 'vertical') return '↑ / ↓';
        if (state.arrowMode === 'horizontal') return '← / →';
        return '↑↓ / ←→';
      },
      getActiveTab: getActiveBottomTab,
      setActiveTab: activateBottomTab,
      getAppearanceSubtab: getActiveAppearanceSubtab,
      setAppearanceSubtab: setActiveAppearanceSubtab,
      onBeforeStart: closeTransientPopups,
      onFinish: function (completed) {
        if (completed) {
          showToast(t('toast.tourDone'), 'success');
        }
      }
    });
  }

  if (el.startTourBtn) {
    el.startTourBtn.addEventListener('click', function () {
      if (Tour) Tour.start(0);
    });
  }

  document.querySelectorAll('[data-try-ref]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var q = btn.getAttribute('data-try-ref') || '';
      closeSettings();
      if (el.refSearchInput) {
        el.refSearchInput.value = q;
        updateSearchClearButtons();
        el.refSearchInput.focus();
        renderRefSearchResults(q);
      }
    });
  });

  document.querySelectorAll('[data-try-text]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var q = btn.getAttribute('data-try-text') || '';
      closeSettings();
      function runSearch() {
        if (el.textSearchInput) {
          el.textSearchInput.value = q;
          updateSearchClearButtons();
          el.textSearchInput.focus();
          renderTextSearchResults(q);
        }
      }
      var curMod = getActiveModule();
      var isUk = !!(curMod && String(curMod.language || '').toLowerCase() === 'uk');
      if (!isUk) {
        var ukMod = state.modules.find(function (m) {
          return String(m.language || '').toLowerCase() === 'uk' && !isModuleHidden(m.id);
        }) || state.modules.find(function (m) {
          return String(m.language || '').toLowerCase() === 'uk';
        });
        if (ukMod) {
          selectModuleById(ukMod.id, { skipLiveSync: true }).then(runSearch);
          return;
        }
      }
      runSearch();
    });
  });

  // Background image upload
  function compressBackgroundDataUrl(rawDataUrl) {
    return new Promise(function (resolve) {
      var MAX_W = 1920;
      var MAX_H = 1080;
      var PASSTHROUGH_BYTES = 1500000;
      var RECOMPRESS_BYTES = 2500000;

      var img = new Image();
      img.onload = function () {
        try {
          var nw = img.naturalWidth || 0;
          var nh = img.naturalHeight || 0;
          if (!nw || !nh) {
            resolve(rawDataUrl);
            return;
          }
          if (nw <= MAX_W && nh <= MAX_H && rawDataUrl.length <= PASSTHROUGH_BYTES) {
            resolve(rawDataUrl);
            return;
          }
          var scale = Math.min(1, MAX_W / nw, MAX_H / nh);
          var w = Math.max(1, Math.round(nw * scale));
          var h = Math.max(1, Math.round(nh * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var out = canvas.toDataURL('image/jpeg', 0.85);
          if (out && out.length > RECOMPRESS_BYTES) {
            out = canvas.toDataURL('image/jpeg', 0.72);
          }
          resolve(out && out.length < rawDataUrl.length ? out : rawDataUrl);
        } catch (e) {
          resolve(rawDataUrl);
        }
      };
      img.onerror = function () {
        resolve(rawDataUrl);
      };
      img.src = rawDataUrl;
    });
  }

  el.uploadBgBtn.addEventListener('click', function () {
    el.uploadBgInput.click();
  });

  el.uploadBgInput.addEventListener('change', function () {
    var file = el.uploadBgInput.files && el.uploadBgInput.files[0];
    if (!file) return;
    var fnameLower = String(file.name || '').toLowerCase();
    var isVideo = (file.type && file.type.indexOf('video/') === 0) ||
      fnameLower.endsWith('.mp4') || fnameLower.endsWith('.webm');
    var isImage = (file.type && file.type.indexOf('image/') === 0) ||
      /\.(png|jpe?g|webp|gif|bmp)$/i.test(fnameLower);

    if (isVideo) {
      if (isDemoMode()) {
        showToast(t('demo.desktopOnly'));
        el.uploadBgInput.value = '';
        return;
      }
      if (!fnameLower.endsWith('.mp4') && !fnameLower.endsWith('.webm')) {
        showToast(t('toast.bgUnsupported'), 'error');
        el.uploadBgInput.value = '';
        return;
      }
      if (file.size > 200 * 1024 * 1024) {
        showToast(t('toast.bgVideoTooLarge'), 'error');
        el.uploadBgInput.value = '';
        return;
      }
      Store.saveBackgroundVideo(file)
        .then(function (saved) {
          if (state.theme.bgImageId) {
            Store.removeBackgroundImage(state.theme.bgImageId);
          }
          state.theme.bgImageId = null;
          state.theme.bgImageDataUrl = null;
          state.theme.bgVideoId = saved.id;
          state.theme.bgVideoUrl = saved.url;
          state.theme.bgVideoName = saved.name || file.name;
          state.bgFileName = saved.name || file.name;
          persistState();
          renderAppearanceControls();
          renderMonitors();
          pushThemeToProjector();
          showToast(t('toast.bgVideoApplied'), 'success');
        })
        .catch(function (err) {
          showToast((err && err.message) || t('toast.bgLoadError'), 'error');
        });
      el.uploadBgInput.value = '';
      return;
    }

    if (!isImage) {
      showToast(t('toast.bgUnsupported'), 'error');
      el.uploadBgInput.value = '';
      return;
    }

    var reader = new FileReader();
    reader.onerror = function () {
      showToast(t('toast.bgLoadError'), 'error');
    };
    reader.onload = function () {
      var dataUrl = String(reader.result || '');
      compressBackgroundDataUrl(dataUrl)
        .then(function (finalDataUrl) {
          return Store.saveBackgroundImage(finalDataUrl, file.name);
        })
        .then(function (saved) {
          if (state.theme.bgVideoUrl) {
            Store.removeBackgroundVideo();
          }
          state.theme.bgVideoId = null;
          state.theme.bgVideoUrl = null;
          state.theme.bgVideoName = '';
          state.theme.bgImageId = saved.id;
          state.theme.bgImageDataUrl = saved.dataUrl;
          state.bgFileName = file.name;
          persistState();
          renderAppearanceControls();
          renderMonitors();
          pushThemeToProjector();
          showToast(t('toast.bgApplied'), 'success');
        })
        .catch(function () {
          showToast(t('toast.bgLoadError'), 'error');
        });
    };
    reader.readAsDataURL(file);
    el.uploadBgInput.value = '';
  });

  el.removeBgBtn.addEventListener('click', function () {
    if (state.theme.bgImageId) {
      Store.removeBackgroundImage(state.theme.bgImageId);
    }
    if (state.theme.bgVideoUrl) {
      Store.removeBackgroundVideo();
    }
    state.theme.bgImageId = null;
    state.theme.bgImageDataUrl = null;
    state.theme.bgVideoId = null;
    state.theme.bgVideoUrl = null;
    state.theme.bgVideoName = '';
    state.bgFileName = '';
    persistState();
    renderAppearanceControls();
    renderMonitors();
    pushThemeToProjector();
  });

  el.dimSlider.addEventListener('input', function () {
    var val = parseInt(el.dimSlider.value, 10) / 100;
    state.theme.dimOpacity = val;
    el.dimValueLabel.textContent = el.dimSlider.value + '%';
    persistState();
    renderAppearanceControls();
    renderMonitors();
    pushThemeToProjector();
  });

  if (el.maxFontSizeSlider) {
    el.maxFontSizeSlider.addEventListener('input', function () {
      var val = parseInt(el.maxFontSizeSlider.value, 10) || 84;
      state.theme.maxFontSize = val;
      if (el.maxFontSizeLabel) el.maxFontSizeLabel.textContent = val + ' px';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  if (el.refSizeSlider) {
    el.refSizeSlider.addEventListener('input', function () {
      var val = parseInt(el.refSizeSlider.value, 10) || 50;
      state.theme.refSize = val;
      if (el.refSizeLabel) el.refSizeLabel.textContent = val + ' px';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  if (el.dualTrScaleSlider) {
    el.dualTrScaleSlider.addEventListener('input', function () {
      var val = parseInt(el.dualTrScaleSlider.value, 10) || 70;
      state.theme.dualTrScale = Math.round(val) / 100;
      if (el.dualTrScaleLabel) el.dualTrScaleLabel.textContent = val + '%';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  if (el.showDualDividerToggle) {
    el.showDualDividerToggle.addEventListener('change', function () {
      state.theme.showDualDivider = !!el.showDualDividerToggle.checked;
      persistState();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  document.querySelectorAll('[data-reset-field]').forEach(function (btn) {
    btn.addEventListener('click', function (evt) {
      evt.stopPropagation();
      var field = btn.getAttribute('data-reset-field');
      if (!field || !(field in Store.DEFAULT_THEME)) return;
      state.theme[field] = Store.DEFAULT_THEME[field];
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  if (el.textColorInput) {
    el.textColorInput.addEventListener('input', function () {
      state.theme.textColor = el.textColorInput.value;
      persistState();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  if (el.refColorInput) {
    el.refColorInput.addEventListener('input', function () {
      state.theme.refColor = el.refColorInput.value;
      persistState();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  document.querySelectorAll('[data-clear-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.clearToBlack = b.getAttribute('data-clear-mode') === 'black';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-weight]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.fontWeight = b.getAttribute('data-weight');
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-lh]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.lineHeight = Number(b.getAttribute('data-lh'));
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-pad]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.paddingPct = Number(b.getAttribute('data-pad'));
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-app-subtab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setActiveAppearanceSubtab(btn.getAttribute('data-app-subtab'));
    });
  });

  document.querySelectorAll('[data-screen-subtab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-screen-subtab');
      document.querySelectorAll('[data-screen-subtab]').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      document.querySelectorAll('#tab-projector .subtab-pane').forEach(function (p) {
        p.classList.toggle('active', p.id === 'screen-subtab-' + id);
      });
    });
  });

  document.querySelectorAll('[data-dual-layout]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.dualLayout = b.getAttribute('data-dual-layout') === 'columns' ? 'columns' : 'stack';
      persistState();
      renderAppearanceControls();
      renderModuleSelect();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-sec-style]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.secondaryStyle = b.getAttribute('data-sec-style') || 'dim';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-dual-ref-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.dualRefMode = b.getAttribute('data-dual-ref-mode') || 'smart';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  var APPEARANCE_SECTION_KEYS = {
    bg: ['presetId', 'bgColor', 'bgGradient', 'textColor', 'refColor', 'accentColor', 'dimOpacity', 'clearToBlack'],
    text: ['fontFamily', 'maxFontSize', 'fontWeight', 'textAlign', 'lineHeight', 'paddingPct'],
    ref: ['refAlign', 'refVPos', 'refSize', 'showTranslation'],
    dual: ['dualLayout', 'secondaryStyle', 'dualRefMode', 'dualTrScale', 'showDualDivider', 'secondaryScale']
  };

  document.querySelectorAll('[data-reset-app-section]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var sec = btn.getAttribute('data-reset-app-section');
      var keys = APPEARANCE_SECTION_KEYS[sec];
      if (!keys) return;
      if (sec === 'bg') {
        if (state.theme.bgImageId) {
          Store.removeBackgroundImage(state.theme.bgImageId);
        }
        if (state.theme.bgVideoUrl) {
          Store.removeBackgroundVideo();
        }
        state.theme.bgImageId = null;
        state.theme.bgImageDataUrl = null;
        state.theme.bgVideoId = null;
        state.theme.bgVideoUrl = null;
        state.theme.bgVideoName = '';
        state.bgFileName = '';
      }
      keys.forEach(function (k) {
        state.theme[k] = Store.DEFAULT_THEME[k];
      });
      persistState();
      renderAppearanceControls();
      renderModuleSelect();
      renderMonitors();
      pushThemeToProjector();
      showToast(t('toast.appearanceReset'), 'success');
    });
  });

  el.showTranslationToggle.addEventListener('change', function () {
    state.theme.showTranslation = el.showTranslationToggle.checked;
    persistState();
    renderAppearanceControls();
    renderMonitors();
    pushThemeToProjector();
  });

  if (el.fontFamilySelect) {
    el.fontFamilySelect.addEventListener('change', function () {
      state.theme.fontFamily = el.fontFamilySelect.value || 'sans';
      el.fontFamilySelect.blur();
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  }

  document.querySelectorAll('[data-align]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.textAlign = b.getAttribute('data-align');
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-ref-align]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.refAlign = b.getAttribute('data-ref-align') || 'right';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  document.querySelectorAll('[data-ref-vpos]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.theme.refVPos = b.getAttribute('data-ref-vpos') === 'top' ? 'top' : 'bottom';
      persistState();
      renderAppearanceControls();
      renderMonitors();
      pushThemeToProjector();
    });
  });

  if (el.previewStage) {
    el.previewStage.addEventListener('dblclick', openPreviewLightbox);
  }
  if (el.lightboxStage) {
    el.lightboxStage.addEventListener('dblclick', closePreviewLightbox);
  }
  if (el.previewLightboxClose) {
    el.previewLightboxClose.addEventListener('click', closePreviewLightbox);
  }
  if (el.previewLightbox) {
    el.previewLightbox.addEventListener('click', function (evt) {
      if (evt.target === el.previewLightbox) closePreviewLightbox();
    });
  }

  function focusSearchInput(inputEl) {
    if (!inputEl) return;
    closeBookPicker();
    closeSettings();
    closeModuleDropdown();
    hideContextMenu();
    inputEl.focus();
    inputEl.select();
  }

  // GLOBAL HOTKEYS
  function isArrowMatch(evt, dir) {
    var hk = state.hotkeys || Store.DEFAULT_HOTKEYS;
    var bound = dir === 'prev' ? hk.prevVerse : hk.nextVerse;
    var code = evt.code || '';
    if (dir === 'prev' && (bound === 'ArrowUp' || bound === 'ArrowLeft')) {
      if (evt.ctrlKey || evt.altKey || evt.metaKey || evt.shiftKey) return false;
      if (state.arrowMode === 'vertical') return code === 'ArrowUp';
      if (state.arrowMode === 'horizontal') return code === 'ArrowLeft';
      return code === 'ArrowUp' || code === 'ArrowLeft';
    }
    if (dir === 'next' && (bound === 'ArrowDown' || bound === 'ArrowRight')) {
      if (evt.ctrlKey || evt.altKey || evt.metaKey || evt.shiftKey) return false;
      if (state.arrowMode === 'vertical') return code === 'ArrowDown';
      if (state.arrowMode === 'horizontal') return code === 'ArrowRight';
      return code === 'ArrowDown' || code === 'ArrowRight';
    }
    return matchesHotkey(evt, bound);
  }

  document.addEventListener('keydown', function (evt) {
    // Hotkey recording mode intercepts the next key press
    if (recordingHotkeyAction) {
      evt.preventDefault();
      evt.stopPropagation();
      if (evt.key === 'Escape') {
        recordingHotkeyAction = null;
        renderHotkeysConfig();
        return;
      }
      var modCodes = ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
      if (modCodes.indexOf(evt.code) !== -1) return;
      var encoded = encodeKeyEvent(evt);
      state.hotkeys = Object.assign({}, Store.DEFAULT_HOTKEYS, state.hotkeys);
      var prevCode = state.hotkeys[recordingHotkeyAction];
      var swapped = false;
      Object.keys(state.hotkeys).forEach(function (actId) {
        if (actId !== recordingHotkeyAction && state.hotkeys[actId] === encoded) {
          state.hotkeys[actId] = prevCode;
          swapped = true;
        }
      });
      state.hotkeys[recordingHotkeyAction] = encoded;
      recordingHotkeyAction = null;
      persistState();
      renderHotkeysConfig();
      applyBehaviorControls();
      pushHotkeysToProjector();
      if (swapped) {
        showToast(t('toast.hotkeySwapped', { key: formatKeyCode(encoded) }), 'success');
      }
      return;
    }

    // Interactive tour isolates keyboard so live projector state is untouched
    if (Tour && Tour.isActive()) {
      Tour.handleKeydown(evt);
      return;
    }

    // Escape closes lightbox, context menu, settings modal, or book picker at any stage
    if (evt.key === 'Escape') {
      if (el.previewLightbox && !el.previewLightbox.classList.contains('hidden')) {
        evt.preventDefault();
        closePreviewLightbox();
        return;
      }
      if (!el.contextMenu.classList.contains('hidden')) {
        evt.preventDefault();
        hideContextMenu();
        return;
      }
      if (el.quickOptsPopover && !el.quickOptsPopover.classList.contains('hidden')) {
        evt.preventDefault();
        closeQuickOptsMenu();
        return;
      }
      if (moduleDropdownOpen) {
        evt.preventDefault();
        closeModuleDropdown();
        return;
      }
      if (el.confirmModal && !el.confirmModal.classList.contains('hidden')) {
        evt.preventDefault();
        closeConfirmDialog();
        return;
      }
      if (el.editModModal && !el.editModModal.classList.contains('hidden')) {
        evt.preventDefault();
        closeEditModModal();
        return;
      }
      if (el.infoModModal && !el.infoModModal.classList.contains('hidden')) {
        evt.preventDefault();
        closeInfoModModal();
        return;
      }
      if (el.addTranslationsModal && !el.addTranslationsModal.classList.contains('hidden')) {
        evt.preventDefault();
        closeAddTranslationsModal();
        return;
      }
      if (settingsOpen) {
        evt.preventDefault();
        closeSettings();
        return;
      }
      if (bookPickerOpen) {
        evt.preventDefault();
        if (bookPickerFilter) {
          bookPickerFilter = '';
          applyBookPickerFilter();
        } else if (flyoutBookId || pinnedBookId || !el.chaptersFlyout.classList.contains('hidden')) {
          pinnedBookId = null;
          hideChaptersFlyout();
        } else {
          closeBookPicker();
        }
        return;
      }
    }

    var hk = state.hotkeys || Store.DEFAULT_HOTKEYS;

    if (bookPickerOpen) {
      if (matchesHotkey(evt, hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks) && hasModifierInBinding(hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks)) {
        evt.preventDefault();
        closeBookPicker();
        return;
      }
      if (evt.key === 'Backspace') {
        if (bookPickerFilter.length > 0) {
          evt.preventDefault();
          bookPickerFilter = bookPickerFilter.slice(0, -1);
          applyBookPickerFilter();
        }
        return;
      }
      if (evt.key === 'Enter' && bookPickerFilter.length > 0) {
        evt.preventDefault();
        var firstMatch = el.bookPickerModal && el.bookPickerModal.querySelector('.filter-first');
        if (firstMatch) {
          var firstBookId = firstMatch.getAttribute('data-book-id');
          if (bookPickerView === 'tiles') {
            showInlineChapters(firstBookId);
          } else {
            pinnedBookId = firstBookId;
            showChaptersFlyout(firstBookId, firstMatch);
          }
        }
        return;
      }
      if (evt.key && evt.key.length === 1 && !evt.ctrlKey && !evt.metaKey && !evt.altKey) {
        if (evt.key === ' ' && !bookPickerFilter) return;
        if (bookPickerFilter.length < 24) {
          evt.preventDefault();
          bookPickerFilter += evt.key;
          applyBookPickerFilter();
        }
        return;
      }
      return;
    }

    // Modifier-based search & picker shortcuts work globally (even inside inputs/modals)
    if (hasModifierInBinding(hk.searchRef) && matchesHotkey(evt, hk.searchRef)) {
      evt.preventDefault();
      focusSearchInput(el.refSearchInput);
      return;
    }
    if (hasModifierInBinding(hk.searchText) && matchesHotkey(evt, hk.searchText)) {
      evt.preventDefault();
      focusSearchInput(el.textSearchInput);
      return;
    }
    if (hasModifierInBinding(hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks) && matchesHotkey(evt, hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks)) {
      evt.preventDefault();
      openBookPicker();
      return;
    }

    function isSubModalOpen() {
      return Boolean(
        (el.addTranslationsModal && !el.addTranslationsModal.classList.contains('hidden')) ||
        (el.editModModal && !el.editModModal.classList.contains('hidden')) ||
        (el.infoModModal && !el.infoModModal.classList.contains('hidden')) ||
        (el.confirmModal && !el.confirmModal.classList.contains('hidden'))
      );
    }

    var tag = (evt.target && evt.target.tagName) ? evt.target.tagName.toLowerCase() : '';
    var isInput = (tag === 'input' || tag === 'textarea' || tag === 'select');
    if (isInput || bookPickerOpen || settingsOpen || isSubModalOpen()) return;

    if ((evt.ctrlKey || evt.metaKey) && !evt.altKey && !evt.shiftKey && evt.code === 'KeyC') {
      var sel = window.getSelection ? window.getSelection() : null;
      var selText = sel ? String(sel || '').trim() : '';
      var anchorNode = sel && sel.anchorNode ? sel.anchorNode : null;
      var anchorEl = anchorNode ? (anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement) : null;
      var selFromInput = Boolean(anchorEl && anchorEl.closest && anchorEl.closest('input, textarea'));
      var slideToCopy = (state.preview && state.preview.reference)
        ? state.preview
        : ((state.live && state.live.reference) ? state.live : null);
      if ((!selText || selFromInput) && slideToCopy) {
        evt.preventDefault();
        copySlideText(slideToCopy);
        return;
      }
    }

    if (evt.key === '/' && !evt.ctrlKey && !evt.altKey && !evt.metaKey) {
      evt.preventDefault();
      focusSearchInput(el.refSearchInput);
    } else if (!hasModifierInBinding(hk.searchRef) && matchesHotkey(evt, hk.searchRef)) {
      evt.preventDefault();
      focusSearchInput(el.refSearchInput);
    } else if (!hasModifierInBinding(hk.searchText) && matchesHotkey(evt, hk.searchText)) {
      evt.preventDefault();
      focusSearchInput(el.textSearchInput);
    } else if (!hasModifierInBinding(hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks) && matchesHotkey(evt, hk.openBooks || Store.DEFAULT_HOTKEYS.openBooks)) {
      evt.preventDefault();
      openBookPicker();
    } else if (matchesHotkey(evt, hk.sendLive)) {
      evt.preventDefault();
      handleSendLiveTrigger();
    } else if (isArrowMatch(evt, 'next')) {
      evt.preventDefault();
      stepLive(1);
    } else if (isArrowMatch(evt, 'prev')) {
      evt.preventDefault();
      stepLive(-1);
    } else if (matchesHotkey(evt, hk.toggleBlack)) {
      evt.preventDefault();
      toggleBlack();
    } else if (matchesHotkey(evt, hk.toggleClear)) {
      evt.preventDefault();
      toggleClear();
    }
  });

  window.addEventListener('resize', function () {
    hideContextMenu();
    setSplitCssVar(getTargetSplitPct());
    renderMonitors();
  });

  window.addEventListener('blur', function () {
    hideContextMenu();
    closeModuleDropdown();
  });

  // Monitor if projector/stage windows get closed
  window.setInterval(function () {
    if (projectorWindow && projectorWindow.closed) {
      projectorWindow = null;
      setProjectorConnected(false);
    }
    if (stageWindow && stageWindow.closed) {
      stageWindow = null;
      setStageConnected(false);
    }
  }, 1500);

  // INITIALIZE
  function applySavedOperatorState(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (saved.activeModuleId) state.activeModuleId = saved.activeModuleId;
    if (saved.secondaryModuleId) state.secondaryModuleId = saved.secondaryModuleId;
    if (saved.lastSecondaryModuleId) state.lastSecondaryModuleId = saved.lastSecondaryModuleId;
    if (saved.layout) state.layout = saved.layout;
    if (saved.splitPct != null && !isNaN(Number(saved.splitPct))) state.splitPct = Number(saved.splitPct);
    if (saved.bookPickerView === 'list' || saved.bookPickerView === 'tiles') state.bookPickerView = saved.bookPickerView;
    if (saved.uiTheme) state.uiTheme = saved.uiTheme;
    if (saved.uiLang === 'uk' || saved.uiLang === 'en') state.uiLang = saved.uiLang;
    if (saved.verseFontSize != null) state.verseFontSize = Number(saved.verseFontSize) || 14;
    else if (saved.uiFontSize) state.verseFontSize = saved.uiFontSize === 'compact' ? 12 : (saved.uiFontSize === 'large' ? 16 : 14);
    if (typeof saved.showVerseFontButtons === 'boolean') state.showVerseFontButtons = saved.showVerseFontButtons;
    if (saved.uiZoom != null) state.uiZoom = Number(saved.uiZoom) || 1.1;
    if (saved.arrowMode) state.arrowMode = saved.arrowMode;
    if (saved.hotkeys && typeof saved.hotkeys === 'object') state.hotkeys = Object.assign({}, Store.DEFAULT_HOTKEYS, saved.hotkeys);
    if (saved.projectorScreenMode) state.projectorScreenMode = saved.projectorScreenMode;
    if (typeof saved.projectorAutoOpen === 'boolean') state.projectorAutoOpen = saved.projectorAutoOpen;
    if (saved.overlayLayout === 'fullscreen' || saved.overlayLayout === 'lower-third') state.overlayLayout = saved.overlayLayout;
    if (typeof saved.overlayLanEnabled === 'boolean') state.overlayLanEnabled = saved.overlayLanEnabled;
    if (typeof saved.overlayLanIp === 'string') state.overlayLanIp = saved.overlayLanIp;
    if (saved.stageScreenMode) state.stageScreenMode = saved.stageScreenMode;
    if (typeof saved.stageShowNext === 'boolean') state.stageShowNext = saved.stageShowNext;
    if (typeof saved.stageShowClock === 'boolean') state.stageShowClock = saved.stageShowClock;
    if (saved.moduleOverrides && typeof saved.moduleOverrides === 'object') state.moduleOverrides = saved.moduleOverrides;
    if (Array.isArray(saved.pinned)) state.pinned = saved.pinned.slice(0, MAX_PINNED);
    else if (Array.isArray(saved.playlist)) state.pinned = saved.playlist.slice(0, MAX_PINNED);
    if (Array.isArray(saved.history)) state.history = saved.history;
    if (saved.theme) state.theme = Store.normalizeTheme(saved.theme);
  }

  function applyVisualAndBehaviorState() {
    setBookPickerView(state.bookPickerView || 'tiles', false);
    applyUiTheme();
    applyVerseFontSize();
    applyVerseFontButtonsVisibility();
    applyUiZoom();
    applyBehaviorControls();
    applyLayout();
  }

  function init() {
    var localSaved = Store.loadOperatorState();
    applySavedOperatorState(localSaved);
    applyVisualAndBehaviorState();

    var remoteStatePromise = typeof Store.fetchRemoteOperatorState === 'function'
      ? Store.fetchRemoteOperatorState()
      : Promise.resolve(null);

    Promise.all([Store.fetchCatalogMeta(), remoteStatePromise]).then(function (pair) {
      var catalogRes = pair[0];
      var remoteSaved = pair[1];
      if (remoteSaved) {
        applySavedOperatorState(remoteSaved);
        applyVisualAndBehaviorState();
      } else if (localSaved) {
        persistState();
      }

      var modules = (catalogRes && Array.isArray(catalogRes.modules)) ? catalogRes.modules : [];
      state.modules = modules;
      if (!modules.some(function (m) { return m.id === state.activeModuleId; }) && modules.length > 0) {
        state.activeModuleId = modules[0].id;
      }
      if (state.secondaryModuleId && !modules.some(function (m) { return m.id === state.secondaryModuleId; })) {
        state.secondaryModuleId = null;
      }

      return ensurePairLoaded(state.activeModuleId, state.secondaryModuleId).then(function () {
        applyUiLang();
        renderVersesList();
        renderHistory();
        renderAppearanceControls();

        // Default preview: Івана 3:16 (or first available verse in partial Bibles)
        var mod = getActiveModule();
        if (mod) {
          var initSearch = Parser.searchBible('Ів 3:16', mod, BOOKS_META);
          if (initSearch.type === 'reference' && initSearch.available) {
            setPreview(buildSlide(initSearch.bookId, initSearch.bookName, initSearch.chapter, initSearch.verses), true);
          } else if (Array.isArray(mod.books) && mod.books.length > 0) {
            var b0 = mod.books[0];
            var chKeys0 = Object.keys(b0.chapters || {}).map(Number).filter(function (n) { return !isNaN(n); }).sort(function (a, b) { return a - b; });
            if (chKeys0.length > 0) {
              var ch0 = chKeys0[0];
              var vKeys0 = Object.keys(b0.chapters[String(ch0)] || {}).map(Number).filter(function (n) { return !isNaN(n); }).sort(function (a, b) { return a - b; });
              if (vKeys0.length > 0) {
                var v0 = vKeys0[0];
                setPreview(buildSlide(b0.id, b0.name, ch0, [{ verse: v0, text: String(b0.chapters[String(ch0)][String(v0)]) }]), true);
              }
            }
          }
        }

        // Restore saved background image or video if present
        Store.loadBackgroundImage(state.theme.bgImageId || null).then(function (bg) {
          var changed = false;
          if (bg && bg.video && bg.video.url) {
            state.theme.bgVideoId = bg.video.id || 'current';
            state.theme.bgVideoUrl = bg.video.url;
            state.theme.bgVideoName = bg.video.name || t('app.savedImage');
            state.bgFileName = state.theme.bgVideoName;
            changed = true;
          } else if (bg && bg.dataUrl) {
            state.theme.bgImageId = bg.id || state.theme.bgImageId || 'current';
            state.theme.bgImageDataUrl = bg.dataUrl;
            state.bgFileName = bg.name || t('app.savedImage');
            changed = true;
          }
          if (changed) {
            renderAppearanceControls();
            renderMonitors();
            pushThemeToProjector();
          }
        });

        // Populate installed OS system fonts in dropdown
        if (el.systemFontsOptgroup && typeof Store.fetchSystemFonts === 'function') {
          Store.fetchSystemFonts().then(function (fonts) {
            if (!Array.isArray(fonts) || fonts.length === 0) return;
            el.systemFontsOptgroup.innerHTML = fonts.map(function (fam) {
              return '<option value="sys:' + escapeHtml(fam) + '">' + escapeHtml(fam) + '</option>';
            }).join('');
            el.systemFontsOptgroup.hidden = false;
            renderAppearanceControls();
          });
        }

        renderMonitors();
        renderOverlayControls();
        pushOverlayStateToServer({
          live: buildLivePayloadForBroadcast(),
          theme: sanitizeThemeForOverlay(state.theme),
          overlay: { layout: state.overlayLayout || 'lower-third' },
          stage: { showNext: state.stageShowNext !== false, showClock: state.stageShowClock !== false }
        });
        syncOverlayServerStatus(true);
        refreshNativeScreens();
        sync.send({ type: 'PING' });
      });
    }).catch(function () {
      applyUiLang();
      if (el.versesList) {
        el.versesList.innerHTML = '<div class="empty-state"><strong>' +
          escapeHtml(t('error.backendOfflineTitle')) + '</strong><br>' +
          escapeHtml(t('error.backendOfflineBody')) + '</div>';
      }
      showToast(t('error.backendOfflineBody'), 'error');
      renderMonitors();
    });
  }

  init();
})();
