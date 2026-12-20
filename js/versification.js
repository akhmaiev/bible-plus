(function (global) {
  'use strict';

  var LINEAR_BLOCKS = {
    GEN: [[31, 32]],
    EXO: [[7, 8], [21, 22]],
    LEV: [[5, 6]],
    NUM: [[12, 13], [16, 17], [29, 30]],
    DEU: [[28, 29]],
    JOS: [[5, 6]],
    '1SA': [[23, 24]],
    '2SA': [[18, 19]],
    '1KI': [[4, 5]],
    '2KI': [[11, 12]],
    '1CH': [[5, 6]],
    '2CH': [[1, 2], [13, 14]],
    NEH: [[3, 4], [9, 10]],
    JOB: [[39, 40, 41]],
    ECC: [[4, 5]],
    SNG: [[6, 7]],
    ISA: [[8, 9]],
    JER: [[8, 9]],
    EZK: [[20, 21]],
    DAN: [[3, 4], [5, 6]],
    HOS: [[1, 2], [11, 12], [13, 14]],
    JOL: [[2, 3, 4]],
    JON: [[1, 2]],
    MIC: [[4, 5]],
    NAM: [[1, 2]],
    ZEC: [[1, 2]],
    MAL: [[3, 4]]
  };

  function findBook(mod, bookId) {
    if (!mod || !Array.isArray(mod.books) || !bookId) return null;
    if (global && global.BibleApp && global.BibleApp.ReferenceParser &&
        typeof global.BibleApp.ReferenceParser.findBookInModule === 'function') {
      return global.BibleApp.ReferenceParser.findBookInModule(mod, bookId);
    }
    var target = String(bookId).toUpperCase();
    for (var i = 0; i < mod.books.length; i++) {
      if (mod.books[i] && String(mod.books[i].id).toUpperCase() === target) {
        return mod.books[i];
      }
    }
    return null;
  }

  function getMaxVerseNum(chObj) {
    if (!chObj || typeof chObj !== 'object') return 0;
    var keys = Object.keys(chObj);
    var maxV = 0;
    for (var i = 0; i < keys.length; i++) {
      var n = parseInt(keys[i], 10);
      if (!isNaN(n) && n > maxV) maxV = n;
    }
    return maxV;
  }

  function getChMax(book, ch) {
    if (!book || !book.chapters) return 0;
    return getMaxVerseNum(book.chapters[String(ch)]);
  }

  function hasVerse(book, ch, v) {
    return !!(book && book.chapters && book.chapters[String(ch)] &&
      book.chapters[String(ch)][String(v)] !== undefined);
  }

  function hasAnyVerseInRange(book, ch, vStart, vEnd) {
    for (var v = vStart; v <= vEnd; v++) {
      if (hasVerse(book, ch, v)) return true;
    }
    return false;
  }

  function makeResult(sBook, ch, vStart, vEnd) {
    var endV = vEnd != null ? vEnd : vStart;
    if (endV < vStart) endV = vStart;
    if (!hasAnyVerseInRange(sBook, ch, vStart, endV)) return null;
    return { chapter: ch, verseStart: vStart, verseEnd: endV };
  }

  function isSynodalPsalms(mod) {
    var psa = findBook(mod, 'PSA');
    if (!psa || !psa.chapters) return false;
    var ch22 = getChMax(psa, 22);
    var ch23 = getChMax(psa, 23);
    if (!ch22 || !ch23) return false;
    return ch22 <= 7 && ch23 >= 8;
  }

  function alignPsalmSuperscription(pLen, sLen, verse) {
    if (pLen > 0 && sLen > 0) {
      var diff = sLen - pLen;
      if (diff !== 0 && Math.abs(diff) <= 2) {
        var sV = verse + diff;
        if (sV < 1) return { headerOnly: true };
        return { verse: sV };
      }
    }
    return { verse: verse };
  }

  function isMerged9_10(psaBook) {
    return getChMax(psaBook, 9) >= 34 && getChMax(psaBook, 10) <= 9;
  }

  function getPs113BlockStyle(psaBook) {
    var c113 = getChMax(psaBook, 113);
    var c114 = getChMax(psaBook, 114);
    var c115 = getChMax(psaBook, 115);
    var c116 = getChMax(psaBook, 116);
    if (c113 >= 24 && c114 <= 10 && c115 <= 12 && c116 <= 4) return 'synodal';
    if (c113 <= 10 && c114 >= 16 && c115 >= 17 && c116 <= 4) return 'shifted-unmerged';
    if (c114 <= 10 && c115 >= 16 && c116 >= 17) return 'western';
    return null;
  }

  function isSplit147(psaBook) {
    var c146 = getChMax(psaBook, 146);
    var c147 = getChMax(psaBook, 147);
    return c146 >= 11 && c146 <= 12 && c147 > 0 && c147 <= 11;
  }

  function isWestern147(psaBook) {
    var c146 = getChMax(psaBook, 146);
    var c147 = getChMax(psaBook, 147);
    return c146 > 0 && c146 <= 10 && c147 >= 18;
  }

  function resolvePs113Block(pBook, sBook, pStyle, sStyle, ch, v) {
    var inDomain = pStyle === 'western' ? (ch >= 114 && ch <= 117) : (ch >= 113 && ch <= 116);
    if (!inDomain) return undefined;

    var canonCh = ch;
    var canonV = v;

    if (pStyle === 'synodal') {
      if (ch === 113) {
        if (v <= 8) {
          canonCh = 114;
          canonV = v;
        } else {
          canonCh = 115;
          canonV = v - 8;
        }
      } else if (ch === 114) {
        canonCh = 116;
        canonV = v;
      } else if (ch === 115) {
        var p115 = getChMax(pBook, 115) || 10;
        canonCh = 116;
        canonV = Math.max(1, (19 - p115) + v);
      } else if (ch === 116) {
        canonCh = 117;
        canonV = v;
      }
    } else if (pStyle === 'shifted-unmerged') {
      canonCh = ch + 1;
      canonV = v;
    }

    var sCh = canonCh;
    var sV = canonV;
    if (sStyle === 'shifted-unmerged') {
      sCh = canonCh - 1;
    } else if (sStyle === 'synodal') {
      if (canonCh === 114) {
        sCh = 113;
        sV = canonV;
      } else if (canonCh === 115) {
        sCh = 113;
        sV = 8 + canonV;
      } else if (canonCh === 116) {
        var s114 = getChMax(sBook, 114) || 9;
        if (canonV <= s114) {
          sCh = 114;
          sV = canonV;
        } else {
          sCh = 115;
          sV = canonV - s114;
        }
      } else if (canonCh === 117) {
        sCh = 116;
        sV = canonV;
      }
    }

    return makeResult(sBook, sCh, sV, sV);
  }

  function resolvePsalmVerse(pMod, sMod, pBook, sBook, ch, v) {
    // 1. Ps 9-10 block
    var pMerged9 = isMerged9_10(pBook);
    var sMerged9 = isMerged9_10(sBook);
    if (pMerged9 !== sMerged9) {
      var mergedBook = pMerged9 ? pBook : sBook;
      var splitBook = pMerged9 ? sBook : pBook;
      var len10 = getChMax(splitBook, 10) || 18;
      var splitA = Math.max(1, getChMax(mergedBook, 9) - len10);

      if (pMerged9 && ch === 9) {
        if (v <= splitA) {
          var alignedW9 = alignPsalmSuperscription(splitA, getChMax(sBook, 9), v);
          if (alignedW9.headerOnly) return { headerOnly: true };
          return makeResult(sBook, 9, alignedW9.verse, alignedW9.verse);
        }
        return makeResult(sBook, 10, v - splitA, v - splitA);
      }
      if (!pMerged9 && (ch === 9 || ch === 10)) {
        if (ch === 9) {
          var alignedS9 = alignPsalmSuperscription(getChMax(pBook, 9), splitA, v);
          if (alignedS9.headerOnly) return { headerOnly: true };
          return makeResult(sBook, 9, alignedS9.verse, alignedS9.verse);
        }
        return makeResult(sBook, 9, splitA + v, splitA + v);
      }
    }

    // 2. Ps 113-116 block
    var p113Style = getPs113BlockStyle(pBook);
    var s113Style = getPs113BlockStyle(sBook);
    if (p113Style && s113Style && p113Style !== s113Style) {
      var res113 = resolvePs113Block(pBook, sBook, p113Style, s113Style, ch, v);
      if (res113 !== undefined) return res113;
    }

    // 3. Ps 146-147 block
    var pSplit147 = isSplit147(pBook);
    var sSplit147 = isSplit147(sBook);
    var pWest147 = isWestern147(pBook);
    var sWest147 = isWestern147(sBook);
    if ((pWest147 && sSplit147) || (pSplit147 && sWest147)) {
      var part1 = getChMax(pSplit147 ? pBook : sBook, 146) || 11;
      if (pWest147 && ch === 147) {
        if (v <= part1) return makeResult(sBook, 146, v, v);
        return makeResult(sBook, 147, v - part1, v - part1);
      }
      if (pSplit147 && ch === 146) {
        return makeResult(sBook, 147, v, v);
      }
      if (pSplit147 && ch === 147) {
        return makeResult(sBook, 147, part1 + v, part1 + v);
      }
    }

    // 4. Main shifted ranges + superscription alignment
    var fromSyn = isSynodalPsalms(pMod);
    var toSyn = isSynodalPsalms(sMod);
    var sCh = ch;
    if (fromSyn !== toSyn) {
      if (!fromSyn && toSyn) {
        if ((ch >= 11 && ch <= 113) || (ch >= 117 && ch <= 146)) sCh = ch - 1;
      } else {
        if ((ch >= 10 && ch <= 112) || (ch >= 116 && ch <= 145)) sCh = ch + 1;
      }
    }

    var pLen = getChMax(pBook, ch);
    var sLen = getChMax(sBook, sCh);
    var aligned = alignPsalmSuperscription(pLen, sLen, v);
    if (aligned.headerOnly) return { headerOnly: true };
    return makeResult(sBook, sCh, aligned.verse, aligned.verse);
  }

  function tryLinearBlock(pBook, sBook, blockChs, ch, v) {
    var pos = -1;
    var pLens = [];
    var sLens = [];
    var pSum = 0;
    var sSum = 0;
    var anyDiff = false;
    var maxChDiff = 0;

    for (var i = 0; i < blockChs.length; i++) {
      var c = blockChs[i];
      if (c === ch) pos = i;
      var pl = getChMax(pBook, c);
      var sl = getChMax(sBook, c);
      pLens.push(pl);
      sLens.push(sl);
      pSum += pl;
      sSum += sl;
      if (pl !== sl) anyDiff = true;
      var d = Math.abs(pl - sl);
      if (d > maxChDiff) maxChDiff = d;
    }

    if (pos === -1 || !anyDiff || pSum <= 0 || sSum <= 0) return null;
    if (maxChDiff === 1 && pSum !== sSum) return null;
    if (maxChDiff >= 2 && Math.abs(pSum - sSum) > 2) return null;

    var linearIdx = v;
    for (var j = 0; j < pos; j++) {
      linearIdx += pLens[j];
    }

    var rem = linearIdx;
    for (var k = 0; k < blockChs.length; k++) {
      if (rem <= sLens[k] || k === blockChs.length - 1) {
        if (rem < 1) return null;
        return makeResult(sBook, blockChs[k], rem, rem);
      }
      rem -= sLens[k];
    }
    return null;
  }

  function trySpecialNonPsalm(pBook, sBook, bid, ch, v) {
    if (bid === 'ROM') {
      var pDox14 = getChMax(pBook, 14) >= 26 && getChMax(pBook, 16) <= 24;
      var sDox14 = getChMax(sBook, 14) >= 26 && getChMax(sBook, 16) <= 24;
      var pDox16 = getChMax(pBook, 14) <= 23 && getChMax(pBook, 16) >= 27;
      var sDox16 = getChMax(sBook, 14) <= 23 && getChMax(sBook, 16) >= 27;
      if (pDox14 && sDox16 && ch === 14 && v >= 24 && v <= 26) {
        return makeResult(sBook, 16, v + 1, v + 1);
      }
      if (pDox16 && sDox14 && ch === 16 && v >= 25 && v <= 27) {
        return makeResult(sBook, 14, v - 1, v - 1);
      }
    }

    if (bid === '2CO') {
      if (ch === 13) {
        var p13 = getChMax(pBook, 13);
        var s13 = getChMax(sBook, 13);
        if (p13 === 13 && s13 === 14) {
          if (v === 12) return makeResult(sBook, 13, 12, 13);
          if (v === 13) return makeResult(sBook, 13, 14, 14);
        } else if (p13 === 14 && s13 === 13) {
          if (v === 12 || v === 13) return makeResult(sBook, 13, 12, 12);
          if (v === 14) return makeResult(sBook, 13, 13, 13);
        }
      } else if (ch === 11) {
        var p11 = getChMax(pBook, 11);
        var s11 = getChMax(sBook, 11);
        if (p11 === 32 && s11 === 33 && v === 32) return makeResult(sBook, 11, 32, 33);
        if (p11 === 33 && s11 === 32 && (v === 32 || v === 33)) return makeResult(sBook, 11, 32, 32);
      }
    }

    if (bid === '3JN' && ch === 1) {
      var p3j = getChMax(pBook, 1);
      var s3j = getChMax(sBook, 1);
      if (p3j === 14 && s3j === 15 && v === 14) return makeResult(sBook, 1, 14, 15);
      if (p3j === 15 && s3j === 14 && (v === 14 || v === 15)) return makeResult(sBook, 1, 14, 14);
    }

    if (bid === 'ACT' && ch === 19) {
      var p19 = getChMax(pBook, 19);
      var s19 = getChMax(sBook, 19);
      if (p19 === 40 && s19 === 41 && v === 40) return makeResult(sBook, 19, 40, 41);
      if (p19 === 41 && s19 === 40 && (v === 40 || v === 41)) return makeResult(sBook, 19, 40, 40);
    }

    if (bid === 'LEV' && ch === 14) {
      var p14 = getChMax(pBook, 14);
      var s14 = getChMax(sBook, 14);
      if (p14 === 56 && s14 === 57) {
        if (v === 55) return makeResult(sBook, 14, 55, 56);
        if (v === 56) return makeResult(sBook, 14, 57, 57);
      } else if (p14 === 57 && s14 === 56) {
        if (v === 55 || v === 56) return makeResult(sBook, 14, 55, 55);
        if (v === 57) return makeResult(sBook, 14, 56, 56);
      }
    }

    if (bid === 'REV' && ch === 12 && v === 18 && !hasVerse(sBook, 12, 18) && hasVerse(sBook, 13, 1)) {
      return makeResult(sBook, 13, 1, 1);
    }

    if (bid === 'ISA' && ch === 64) {
      var p64 = getChMax(pBook, 64);
      var s64 = getChMax(sBook, 64);
      if (p64 === 11 && s64 === 12) return makeResult(sBook, 64, v + 1, v + 1);
      if (p64 === 12 && s64 === 11) {
        if (v === 1) return makeResult(sBook, 63, 19, 19);
        return makeResult(sBook, 64, v - 1, v - 1);
      }
    }

    if (bid === '1SA' && (ch === 20 || ch === 21)) {
      var p20 = getChMax(pBook, 20);
      var p21 = getChMax(pBook, 21);
      var s20 = getChMax(sBook, 20);
      var s21 = getChMax(sBook, 21);
      if (p20 !== s20 || p21 !== s21) {
        if (p20 + p21 === s20 + s21) {
          return tryLinearBlock(pBook, sBook, [20, 21], ch, v);
        }
        if (p20 === 42 && p21 === 15 && s20 === 43 && s21 === 15 && ch === 20 && v === 42) {
          return makeResult(sBook, 20, 42, 43);
        }
        if (p20 === 43 && p21 === 15 && s20 === 42 && s21 === 15 && ch === 20 && (v === 42 || v === 43)) {
          return makeResult(sBook, 20, 42, 42);
        }
        if (p20 === 42 && p21 === 16 && s20 === 42 && s21 === 15 && ch === 21) {
          if (v === 1) return makeResult(sBook, 20, 42, 42);
          return makeResult(sBook, 21, v - 1, v - 1);
        }
        if (p20 === 42 && p21 === 15 && s20 === 42 && s21 === 16 && ch === 21) {
          return makeResult(sBook, 21, v + 1, v + 1);
        }
      }
    }

    return null;
  }

  function resolveVerse(pMod, sMod, bookId, chapter, verse) {
    var pBook = findBook(pMod, bookId);
    var sBook = findBook(sMod, bookId);
    if (!pBook || !sBook || !pBook.chapters || !sBook.chapters) return null;

    var bid = String(bookId).toUpperCase();
    var ch = Number(chapter);
    var v = Number(verse);
    if (!ch || !v) return null;

    if (bid === 'PSA') {
      return resolvePsalmVerse(pMod, sMod, pBook, sBook, ch, v);
    }

    var special = trySpecialNonPsalm(pBook, sBook, bid, ch, v);
    if (special) return special;

    var blocks = LINEAR_BLOCKS[bid];
    if (blocks) {
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i].indexOf(ch) !== -1) {
          var mapped = tryLinearBlock(pBook, sBook, blocks[i], ch, v);
          if (mapped) return mapped;
        }
      }
    }

    return makeResult(sBook, ch, v, v);
  }

  function resolvePosition(pMod, sMod, bookId, chapter, verse) {
    var mapped = resolveVerse(pMod, sMod, bookId, chapter, verse);
    if (mapped && !mapped.headerOnly) return mapped;
    if (mapped && mapped.headerOnly) {
      var targetCh = mapChapter(pMod, sMod, bookId, chapter);
      var sBook = findBook(sMod, bookId);
      if (sBook && hasVerse(sBook, targetCh, 1)) {
        return { chapter: targetCh, verseStart: 1, verseEnd: 1 };
      }
    }
    return null;
  }

  function mapChapter(pMod, sMod, bookId, chapter) {
    var ch = Number(chapter);
    var pBook = findBook(pMod, bookId);
    var sBook = findBook(sMod, bookId);
    if (!pBook || !sBook || !pBook.chapters || !sBook.chapters) return ch;

    var pChObj = pBook.chapters[String(ch)];
    if (pChObj) {
      var keys = Object.keys(pChObj).map(Number).filter(function (n) { return !isNaN(n) && n > 0; }).sort(function (a, b) { return a - b; });
      for (var i = 0; i < Math.min(3, keys.length); i++) {
        var mapped = resolveVerse(pMod, sMod, bookId, ch, keys[i]);
        if (mapped && !mapped.headerOnly && mapped.chapter) {
          return mapped.chapter;
        }
      }
    }

    if (sBook.chapters[String(ch)]) return ch;
    var sChs = Object.keys(sBook.chapters).map(Number).filter(function (n) { return !isNaN(n) && n > 0; }).sort(function (a, b) { return a - b; });
    if (sChs.length > 0) {
      for (var j = sChs.length - 1; j >= 0; j--) {
        if (sChs[j] <= ch) return sChs[j];
      }
      return sChs[0];
    }
    return ch;
  }

  var api = {
    isSynodalPsalms: isSynodalPsalms,
    mapChapter: mapChapter,
    resolveVerse: resolveVerse,
    resolvePosition: resolvePosition
  };

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.Versification = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
