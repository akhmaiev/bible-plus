(function (global) {
  'use strict';

  var EN_TO_UK_MAP = {
    'q': 'й', 'w': 'ц', 'e': 'у', 'r': 'к', 't': 'е', 'y': 'н', 'u': 'г', 'i': 'ш', 'o': 'щ', 'p': 'з', '[': 'х', ']': 'ї',
    'a': 'ф', 's': 'і', 'd': 'в', 'f': 'а', 'g': 'п', 'h': 'р', 'j': 'о', 'k': 'л', 'l': 'д', ';': 'ж', "'": 'є',
    'z': 'я', 'x': 'ч', 'c': 'с', 'v': 'м', 'b': 'и', 'n': 'т', 'm': 'ь', ',': 'б', '.': 'ю',
    'Q': 'Й', 'W': 'Ц', 'E': 'У', 'R': 'К', 'T': 'Е', 'Y': 'Н', 'U': 'Г', 'I': 'Ш', 'O': 'Щ', 'P': 'З', '{': 'Х', '}': 'Ї',
    'A': 'Ф', 'S': 'І', 'D': 'В', 'F': 'А', 'G': 'П', 'H': 'Р', 'J': 'О', 'K': 'Л', 'L': 'Д', ':': 'Ж', '"': 'Є',
    'Z': 'Я', 'X': 'Ч', 'C': 'С', 'V': 'М', 'B': 'И', 'N': 'Т', 'M': 'Ь', '<': 'Б', '>': 'Ю'
  };

  function fixKeyboardLayout(str) {
    if (!str) return '';
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      // Keep ':' when it acts as a chapter:verse separator between digits (e.g. 1rjh 13:4-7)
      if (ch === ':' && i > 0 && i + 1 < str.length && /\d/.test(str.charAt(i - 1)) && /\d/.test(str.charAt(i + 1))) {
        out += ch;
        continue;
      }
      // Keep '.' when it acts as a chapter.verse separator between digits (e.g. sd 3.16)
      if (ch === '.' && i > 0 && i + 1 < str.length && /\d/.test(str.charAt(i - 1)) && /\d/.test(str.charAt(i + 1))) {
        out += ch;
        continue;
      }
      out += Object.prototype.hasOwnProperty.call(EN_TO_UK_MAP, ch) ? EN_TO_UK_MAP[ch] : ch;
    }
    return out;
  }

  function hasLatinLetters(str) {
    return /[a-zA-Z]/.test(str || '');
  }

  function normalizeText(str) {
    if (!str) return '';
    return String(str)
      .replace(/[\u0300\u0301]/g, '')
      .toLowerCase()
      .replace(/[’'`ʼ]/g, "'")
      .replace(/[«»""„“—–\-,.!?;:()\[\]{}…]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeBookKey(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .replace(/[’'`ʼ]/g, '')
      .replace(/[.\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function compactBookKey(str) {
    return normalizeBookKey(str).replace(/\s+/g, '');
  }

  function getBooksMetaList(booksMeta) {
    if (Array.isArray(booksMeta)) return booksMeta;
    if (global && global.BibleApp && Array.isArray(global.BibleApp.BOOKS_META)) {
      return global.BibleApp.BOOKS_META;
    }
    return [];
  }

  function matchBook(bookToken, booksMeta) {
    var list = getBooksMetaList(booksMeta);
    var norm = normalizeBookKey(bookToken);
    var comp = compactBookKey(bookToken);
    if (!comp) return null;

    var i, j, book, aliasNorm, aliasComp, nameNorm, nameComp, shortComp;

    // 1. Exact alias / name / shortName / id match
    for (i = 0; i < list.length; i++) {
      book = list[i];
      nameNorm = normalizeBookKey(book.name);
      nameComp = compactBookKey(book.name);
      shortComp = compactBookKey(book.shortName);
      if (comp === book.id.toLowerCase() || norm === nameNorm || comp === nameComp || comp === shortComp) {
        return book;
      }
      if (Array.isArray(book.aliases)) {
        for (j = 0; j < book.aliases.length; j++) {
          aliasNorm = normalizeBookKey(book.aliases[j]);
          aliasComp = compactBookKey(book.aliases[j]);
          if (norm === aliasNorm || comp === aliasComp) {
            return book;
          }
        }
      }
    }

    // 2. Unambiguous prefix match (length >= 2)
    if (comp.length >= 2) {
      var prefixMatches = [];
      for (i = 0; i < list.length; i++) {
        book = list[i];
        nameComp = compactBookKey(book.name);
        shortComp = compactBookKey(book.shortName);
        var matched = (nameComp.indexOf(comp) === 0 || shortComp.indexOf(comp) === 0);
        if (!matched && Array.isArray(book.aliases)) {
          for (j = 0; j < book.aliases.length; j++) {
            aliasComp = compactBookKey(book.aliases[j]);
            if (aliasComp.indexOf(comp) === 0) {
              matched = true;
              break;
            }
          }
        }
        if (matched) prefixMatches.push(book);
      }
      if (prefixMatches.length === 1) {
        return prefixMatches[0];
      }
    }

    return null;
  }

  var TRANSLIT_DIGRAPHS = [
    ['shch', 'щ'],
    ['zh', 'ж'],
    ['kh', 'х'],
    ['ts', 'ц'],
    ['ch', 'ч'],
    ['sh', 'ш'],
    ['ya', 'я'],
    ['yu', 'ю'],
    ['ye', 'є'],
    ['yi', 'ї'],
    ['yo', 'йо'],
    ['iu', 'ю'],
    ['ia', 'я']
  ];

  var TRANSLIT_SINGLE = {
    'a': 'а', 'b': 'б', 'v': 'в', 'g': 'г', 'h': 'г', 'd': 'д', 'e': 'е',
    'z': 'з', 'y': 'и', 'i': 'і', 'j': 'й', 'k': 'к', 'l': 'л', 'm': 'м',
    'n': 'н', 'o': 'о', 'p': 'п', 'r': 'р', 's': 'с', 't': 'т', 'u': 'у',
    'f': 'ф', 'c': 'к', 'w': 'в', 'x': 'кс', 'q': 'к'
  };

  function transliterateLatToUk(str) {
    if (!str) return '';
    var src = String(str).toLowerCase();
    var out = '';
    var i = 0;
    while (i < src.length) {
      var matched = false;
      for (var d = 0; d < TRANSLIT_DIGRAPHS.length; d++) {
        var pair = TRANSLIT_DIGRAPHS[d];
        if (src.substr(i, pair[0].length) === pair[0]) {
          out += pair[1];
          i += pair[0].length;
          matched = true;
          break;
        }
      }
      if (matched) continue;
      var ch = src.charAt(i);
      out += Object.prototype.hasOwnProperty.call(TRANSLIT_SINGLE, ch) ? TRANSLIT_SINGLE[ch] : ch;
      i++;
    }
    return out;
  }

  function normalizeOrdinalPrefix(str) {
    if (!str) return '';
    var s = String(str).trim();
    // Roman numerals at start (Latin I/II/III/IV or Cyrillic І/ІІ/ІІІ/ІV)
    s = s.replace(/^(iv|іv|iii|ііі|ii|іі|i|і)(?=\s*[\s.\-]\s*[а-яёіїєґa-z])/i, function (m) {
      var low = m.toLowerCase();
      if (low === 'iv' || low === 'іv') return '4';
      if (low === 'iii' || low === 'ііі') return '3';
      if (low === 'ii' || low === 'іі') return '2';
      return '1';
    });
    // Ordinal words & suffixes at start
    s = s.replace(/^(перше|перша|перший|1\s*-?\s*ше|1\s*-?\s*е|1\s*-?\s*й)(?=\s+[а-яёіїєґa-z])/i, '1');
    s = s.replace(/^(друге|друга|другий|2\s*-?\s*ге|2\s*-?\s*е|2\s*-?\s*й)(?=\s+[а-яёіїєґa-z])/i, '2');
    s = s.replace(/^(третє|третя|третій|3\s*-?\s*тє|3\s*-?\s*є|3\s*-?\s*е|3\s*-?\s*й)(?=\s+[а-яёіїєґa-z])/i, '3');
    s = s.replace(/^(четверте|четверта|четвертий|4\s*-?\s*те|4\s*-?\s*е|4\s*-?\s*й)(?=\s+[а-яёіїєґa-z])/i, '4');
    // Compact forms like "1-е", "1ше", "2ге", "4те" directly before word without space
    s = s.replace(/^([1-4])\s*-?\s*(?:ше|ге|тє|те|е|є|я)(?=\s+)/i, '$1');
    return s.replace(/\s+/g, ' ').trim();
  }

  function phoneticKey(str) {
    if (!str) return '';
    return compactBookKey(str)
      .replace(/[їіиы]/g, 'і')
      .replace(/[єеэ]/g, 'е')
      .replace(/[ґг]/g, 'г')
      .replace(/([клнст])\1+/g, '$1');
  }

  function levenshtein(a, b) {
    var la = a.length;
    var lb = b.length;
    if (la === 0) return lb;
    if (lb === 0) return la;
    var prev = new Array(lb + 1);
    var curr = new Array(lb + 1);
    var i, j, cost;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      curr[0] = i;
      for (j = 1; j <= lb; j++) {
        cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(
          prev[j] + 1,
          curr[j - 1] + 1,
          prev[j - 1] + cost
        );
      }
      var tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[lb];
  }

  function isSubsequence(sub, full) {
    var si = 0;
    for (var fi = 0; fi < full.length && si < sub.length; fi++) {
      if (full.charAt(fi) === sub.charAt(si)) si++;
    }
    return si === sub.length;
  }

  function getBookLeadingDigit(book) {
    var m = String(book.name || '').match(/^([1-3])\b/);
    return m ? m[1] : '';
  }

  function scoreCandidateString(qComp, qPhon, candNorm, candComp, candPhon) {
    if (!qComp || !candComp) return 0;

    // 1. Exact
    if (qComp === candComp || (qPhon && qPhon === candPhon)) {
      return 1000;
    }

    // 2. Prefix
    if (candComp.indexOf(qComp) === 0 || (qPhon && candPhon.indexOf(qPhon) === 0)) {
      var denom = Math.max(candComp.length, qComp.length, 1);
      return 800 + Math.round(90 * (qComp.length / denom));
    }

    // 3. Word-inside-name prefix match (e.g. "навин" -> "Ісуса Навина")
    if (qComp.length >= 2) {
      var words = candNorm.split(' ');
      for (var w = 1; w < words.length; w++) {
        var wd = words[w];
        var wdPhon = phoneticKey(wd);
        if (wd.indexOf(qComp) === 0 || (qPhon && wdPhon.indexOf(qPhon) === 0)) {
          return 660;
        }
      }
    }

    // 4. Subsequence match (e.g. "крт" -> "1коринтян", "пвт" -> "повторення")
    if (qComp.length >= 2 && isSubsequence(qComp, candComp)) {
      return 500 + Math.round(60 * (qComp.length / Math.max(candComp.length, 1)));
    }
    if (qPhon && qPhon.length >= 2 && isSubsequence(qPhon, candPhon)) {
      return 485 + Math.round(60 * (qPhon.length / Math.max(candPhon.length, 1)));
    }

    // 5. Fuzzy Levenshtein match
    if (qComp.length >= 3) {
      var distComp = levenshtein(qComp, candComp);
      var distPhon = qPhon ? levenshtein(qPhon, candPhon) : distComp;
      var bestDist = Math.min(distComp, distPhon);
      if (bestDist <= 1) {
        return 420 - bestDist * 60;
      }
      if (qComp.length >= 6 && bestDist <= 2) {
        return 380 - bestDist * 60;
      }
      // Prefix-window Levenshtein for partial typos (e.g. "корен" -> "коринтян")
      if (qComp.length >= 4 && candComp.length >= qComp.length) {
        var winComp = candComp.slice(0, qComp.length + 1);
        var winPhon = candPhon.slice(0, (qPhon ? qPhon.length : qComp.length) + 1);
        var winDist = Math.min(
          levenshtein(qComp, winComp),
          levenshtein(qComp, candComp.slice(0, qComp.length)),
          qPhon ? levenshtein(qPhon, winPhon) : 99,
          qPhon ? levenshtein(qPhon, candPhon.slice(0, qPhon.length)) : 99
        );
        if (winDist <= 1) {
          return 350;
        }
      }
    }

    return 0;
  }

  function suggestBooks(rawBookToken, booksMeta, maxResults) {
    var list = getBooksMetaList(booksMeta);
    var trimmed = String(rawBookToken || '').trim();
    if (!trimmed) return [];

    var variants = [];
    var directNorm = normalizeOrdinalPrefix(trimmed);
    variants.push({ via: 'direct', token: directNorm, bonus: 15 });

    if (hasLatinLetters(trimmed) || /[,.]/.test(trimmed)) {
      var fixedLayout = normalizeOrdinalPrefix(fixKeyboardLayout(trimmed));
      if (fixedLayout && fixedLayout.toLowerCase() !== directNorm.toLowerCase()) {
        variants.push({ via: 'layout', token: fixedLayout, bonus: 5 });
      }
    }

    if (hasLatinLetters(trimmed)) {
      var translit = normalizeOrdinalPrefix(transliterateLatToUk(trimmed));
      if (translit && translit.toLowerCase() !== directNorm.toLowerCase()) {
        variants.push({ via: 'translit', token: translit, bonus: 0 });
      }
    }

    var bestById = {};

    for (var vi = 0; vi < variants.length; vi++) {
      var v = variants[vi];
      var qComp = compactBookKey(v.token);
      if (!qComp) continue;
      var qPhon = phoneticKey(v.token);
      var qDigitMatch = qComp.match(/^([1-4])/);
      var qDigit = qDigitMatch ? qDigitMatch[1] : '';
      var qNoDigitComp = qDigit ? qComp.slice(1) : qComp;
      var qNoDigitPhon = qDigit ? phoneticKey(qNoDigitComp) : qPhon;

      // Handle bare digit input like "1", "2", "3", "4"
      if (/^[1-4]$/.test(qComp)) {
        for (var di = 0; di < list.length; di++) {
          var dBook = list[di];
          var dHasAliasDigit = Array.isArray(dBook.aliases) && dBook.aliases.some(function (a) {
            return compactBookKey(a).charAt(0) === qComp;
          });
          if (getBookLeadingDigit(dBook) === qComp || dHasAliasDigit) {
            var dScore = 700 + v.bonus;
            if (!bestById[dBook.id] || dScore > bestById[dBook.id].score) {
              bestById[dBook.id] = {
                book: dBook,
                score: dScore,
                matchedVia: v.via,
                correctedToken: v.token
              };
            }
          }
        }
        continue;
      }

      for (var bi = 0; bi < list.length; bi++) {
        var book = list[bi];
        var bookDigit = getBookLeadingDigit(book);
        var candidates = [book.name, book.shortName, book.id];
        if (Array.isArray(book.aliases)) {
          for (var ai = 0; ai < book.aliases.length; ai++) {
            candidates.push(book.aliases[ai]);
          }
        }

        var bookBest = 0;

        for (var ci = 0; ci < candidates.length; ci++) {
          var candRaw = candidates[ci];
          var candNorm = normalizeBookKey(candRaw);
          var candComp = compactBookKey(candRaw);
          var candPhon = phoneticKey(candRaw);

          var sc = scoreCandidateString(qComp, qPhon, candNorm, candComp, candPhon);

          // If query has NO leading digit and book is numbered (e.g. "кор" vs "1 Коринтян")
          if (!qDigit && bookDigit) {
            var strippedNorm = candNorm.replace(/^[1-3]\s*/, '').trim();
            var strippedComp = compactBookKey(strippedNorm);
            var strippedPhon = phoneticKey(strippedNorm);
            if (strippedComp) {
              var scNoDigit = scoreCandidateString(qComp, qPhon, strippedNorm, strippedComp, strippedPhon);
              if (scNoDigit > 0) {
                scNoDigit = Math.max(0, scNoDigit - 25);
                if (scNoDigit > sc) sc = scNoDigit;
              }
            }
          }

          if (sc > bookBest) bookBest = sc;
        }

        // Also allow matching "1кор" when query digit matches book digit against unnumbered part
        if (qDigit && bookDigit && qDigit === bookDigit && qNoDigitComp) {
          for (var ci2 = 0; ci2 < candidates.length; ci2++) {
            var cNorm2 = normalizeBookKey(candidates[ci2]).replace(/^[1-3]\s*/, '').trim();
            var cComp2 = compactBookKey(cNorm2);
            var cPhon2 = phoneticKey(cNorm2);
            var sc2 = scoreCandidateString(qNoDigitComp, qNoDigitPhon, cNorm2, cComp2, cPhon2);
            if (sc2 > bookBest) bookBest = sc2;
          }
        }

        if (bookBest <= 0) continue;

        if (qDigit) {
          var aliasHasDigit = Array.isArray(book.aliases) && book.aliases.some(function (a) {
            return compactBookKey(a).charAt(0) === qDigit;
          });
          if (bookDigit === qDigit || aliasHasDigit) bookBest += 120;
          else bookBest -= 400;
        }

        bookBest += v.bonus;

        if (bookBest > 0 && (!bestById[book.id] || bookBest > bestById[book.id].score)) {
          bestById[book.id] = {
            book: book,
            score: bookBest,
            matchedVia: v.via,
            correctedToken: v.token
          };
        }
      }
    }

    var results = Object.keys(bestById).map(function (id) { return bestById[id]; });
    results.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (a.book.order || 0) - (b.book.order || 0);
    });

    return results.slice(0, maxResults || 8);
  }

  function getModuleChapterNumbers(activeModule, bookId) {
    var modBook = findBookInModule(activeModule, bookId);
    if (!modBook || !modBook.chapters) return [];
    return Object.keys(modBook.chapters)
      .map(function (k) { return parseInt(k, 10); })
      .filter(function (n) { return !isNaN(n); })
      .sort(function (a, b) { return a - b; });
  }

  function searchReference(rawQuery, activeModule, booksMeta, maxSuggestions) {
    var trimmed = String(rawQuery || '').trim();
    if (!trimmed) {
      return { type: 'reference', items: [], layoutFixed: false, transliterated: false, correctedQuery: '' };
    }

    var cleaned = trimmed.replace(/^[«»""']+|[«»""']+$/g, '').replace(/[–—]/g, '-').trim();
    var normalized = normalizeOrdinalPrefix(cleaned);

    // Match: <bookPart> <chapter> [sep <verseStart> [- <verseEnd>]]
    var refTailRe = /^((?:[1-4]\s*)?[а-яёіїєґА-ЯЁІЇЄҐa-zA-Z’'`ʼ]+(?:\s+[а-яёіїєґА-ЯЁІЇЄҐa-zA-Z’'`ʼ]+)*)\s*\.?\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*-\s*(\d+))?)?$/;
    var m = normalized.match(refTailRe);
    var layoutPreFixed = false;

    if (!m && /[a-zA-Z,.;\[\]']/.test(cleaned)) {
      var fixedCleaned = normalizeOrdinalPrefix(fixKeyboardLayout(cleaned));
      var fm = fixedCleaned.match(refTailRe);
      if (fm) {
        m = fm;
        layoutPreFixed = true;
      }
    }

    if (m) {
      var bookPart = m[1].trim();
      var chapter = parseInt(m[2], 10);
      var chapterOnly = (m[3] === undefined);
      var verseStart = chapterOnly ? 1 : parseInt(m[3], 10);
      var verseEnd = m[4] !== undefined ? parseInt(m[4], 10) : verseStart;

      if (verseStart < 1) verseStart = 1;
      if (verseEnd < verseStart) {
        var tmpV = verseStart;
        verseStart = verseEnd;
        verseEnd = tmpV;
      }

      var bookMatches = suggestBooks(bookPart, booksMeta, 5);
      if (bookMatches.length === 0) {
        return { type: 'reference', items: [], layoutFixed: false, transliterated: false, correctedQuery: trimmed };
      }

      var selectedMatches;
      if (bookMatches[0].score >= 950 && (bookMatches.length < 2 || bookMatches[1].score < 900)) {
        selectedMatches = [bookMatches[0]];
      } else {
        var topScore = bookMatches[0].score;
        selectedMatches = bookMatches.filter(function (bm, idx) {
          return idx === 0 || (topScore - bm.score <= 150);
        }).slice(0, 4);
      }

      var items = [];
      for (var i = 0; i < selectedMatches.length; i++) {
        var bm = selectedMatches[i];
        var refObj = {
          bookId: bm.book.id,
          book: bm.book,
          chapter: chapter,
          verseStart: verseStart,
          verseEnd: verseEnd,
          chapterOnly: chapterOnly
        };
        var resolved = resolveReferenceVerses(refObj, activeModule);
        var bookName = resolved.bookName || bm.book.name;
        var vStart = resolved.available ? resolved.verseStart : verseStart;
        var vEnd = resolved.available ? resolved.verseEnd : verseEnd;
        var refLabel = formatReference(bookName, chapter, vStart, vEnd);

        if (resolved.available) {
          items.push({
            kind: 'verse',
            bookId: bm.book.id,
            bookName: bookName,
            chapter: chapter,
            verseStart: vStart,
            verseEnd: vEnd,
            reference: refLabel,
            text: resolved.verses.map(function (v) { return v.text; }).join(' '),
            verses: resolved.verses,
            available: true,
            matchedVia: bm.matchedVia,
            correctedToken: bm.correctedToken
          });
        } else {
          items.push({
            kind: 'unavailable',
            bookId: bm.book.id,
            bookName: bookName,
            chapter: chapter,
            verseStart: verseStart,
            verseEnd: verseEnd,
            reference: refLabel,
            reason: resolved.reason,
            availableChapters: getModuleChapterNumbers(activeModule, bm.book.id),
            availableVerses: resolved.availableVerses || [],
            available: false,
            matchedVia: bm.matchedVia,
            correctedToken: bm.correctedToken
          });
        }
      }

      items.sort(function (a, b) {
        if (a.available === b.available) return 0;
        return a.available ? -1 : 1;
      });

      var topVia = layoutPreFixed ? 'layout' : selectedMatches[0].matchedVia;
      var correctedStr = selectedMatches[0].correctedToken + ' ' + chapter + (chapterOnly ? '' : ':' + verseStart + (verseEnd !== verseStart ? '-' + verseEnd : ''));

      return {
        type: 'reference',
        items: items,
        layoutFixed: topVia === 'layout',
        transliterated: topVia === 'translit',
        originalQuery: trimmed,
        correctedQuery: correctedStr
      };
    }

    // Book-only / partial input
    var suggestions = suggestBooks(cleaned, booksMeta, maxSuggestions || 8);
    var bookItems = suggestions.map(function (sm) {
      var modBook = findBookInModule(activeModule, sm.book.id);
      var chNums = getModuleChapterNumbers(activeModule, sm.book.id);
      return {
        kind: 'book',
        bookId: sm.book.id,
        bookName: modBook && modBook.name ? modBook.name : sm.book.name,
        shortName: sm.book.shortName,
        chapterCount: chNums.length,
        available: chNums.length > 0,
        matchedVia: sm.matchedVia,
        correctedToken: sm.correctedToken
      };
    });

    var via0 = suggestions.length > 0 ? suggestions[0].matchedVia : 'direct';
    return {
      type: 'reference',
      items: bookItems,
      layoutFixed: via0 === 'layout',
      transliterated: via0 === 'translit',
      originalQuery: trimmed,
      correctedQuery: suggestions.length > 0 ? suggestions[0].correctedToken : trimmed
    };
  }

  function searchText(rawQuery, activeModule, booksMeta, maxResults) {
    var trimmed = String(rawQuery || '').trim();
    if (!trimmed) {
      return { type: 'text', results: [], layoutFixed: false, originalQuery: '', correctedQuery: '' };
    }

    var textResults = fullTextSearchSingle(trimmed, activeModule, booksMeta, maxResults);
    if (textResults.length > 0) {
      return {
        type: 'text',
        results: textResults,
        layoutFixed: false,
        originalQuery: trimmed,
        correctedQuery: trimmed
      };
    }

    if (hasLatinLetters(trimmed) || /[,.]/.test(trimmed)) {
      var fixedQuery = fixKeyboardLayout(trimmed);
      if (fixedQuery !== trimmed) {
        var fixedResults = fullTextSearchSingle(fixedQuery, activeModule, booksMeta, maxResults);
        if (fixedResults.length > 0) {
          return {
            type: 'text',
            results: fixedResults,
            layoutFixed: true,
            originalQuery: trimmed,
            correctedQuery: fixedQuery
          };
        }
      }
    }

    return {
      type: 'text',
      results: [],
      layoutFixed: false,
      originalQuery: trimmed,
      correctedQuery: trimmed
    };
  }

  function parseReferenceSingle(raw, booksMeta) {
    var s = String(raw || '').trim();
    if (!s) return null;

    // Strip surrounding quotes if present
    s = s.replace(/^[«»""']+|[«»""']+$/g, '').trim();
    // Normalize dashes
    s = s.replace(/[–—]/g, '-');
    // Normalize Roman numerals and ordinal words
    s = normalizeOrdinalPrefix(s);

    // Match: <book> <chapter> (optional sep <verseStart> (optional - <verseEnd>))
    // Book may start with optional leading digit (e.g. 1Кор, 1 Кор, 1-е Кор, 4 цар)
    var re = /^((?:[1-4](?:\s*-?\s*[ея])?\s*)?[а-яёіїєґА-ЯЁІЇЄҐa-zA-Z’'`ʼ]+(?:\s+[а-яёіїєґА-ЯЁІЇЄҐa-zA-Z’'`ʼ]+)*)\s*\.?\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*-\s*(\d+))?)?$/;
    var m = s.match(re);
    if (!m) return null;

    var bookPart = m[1].replace(/\s*-?\s*[ея]\s+/i, ' ').trim();
    var book = matchBook(bookPart, booksMeta);
    if (!book) return null;

    var chapter = parseInt(m[2], 10);
    if (!chapter || chapter < 1) return null;

    var chapterOnly = (m[3] === undefined);
    var verseStart = chapterOnly ? 1 : parseInt(m[3], 10);
    var verseEnd = m[4] !== undefined ? parseInt(m[4], 10) : verseStart;

    if (verseStart < 1) verseStart = 1;
    if (verseEnd < verseStart) {
      var tmp = verseStart;
      verseStart = verseEnd;
      verseEnd = tmp;
    }

    return {
      bookId: book.id,
      book: book,
      chapter: chapter,
      verseStart: verseStart,
      verseEnd: verseEnd,
      chapterOnly: chapterOnly
    };
  }

  function parseReference(rawQuery, booksMeta) {
    var trimmed = String(rawQuery || '').trim();
    if (!trimmed) return null;

    var direct = parseReferenceSingle(trimmed, booksMeta);
    if (direct) {
      direct.layoutFixed = false;
      direct.originalQuery = trimmed;
      direct.correctedQuery = trimmed;
      return direct;
    }

    if (hasLatinLetters(trimmed) || /[,.;\[\]']/.test(trimmed)) {
      var fixed = fixKeyboardLayout(trimmed);
      if (fixed !== trimmed) {
        var fixedMatch = parseReferenceSingle(fixed, booksMeta);
        if (fixedMatch) {
          fixedMatch.layoutFixed = true;
          fixedMatch.originalQuery = trimmed;
          fixedMatch.correctedQuery = fixed;
          return fixedMatch;
        }
      }
    }

    return null;
  }

  function formatReference(bookName, chapter, verseStart, verseEnd) {
    var base = bookName + ' ' + chapter;
    if (!verseStart) return base;
    if (!verseEnd || verseEnd === verseStart) {
      return base + ':' + verseStart;
    }
    return base + ':' + verseStart + '–' + verseEnd;
  }

  function findBookInModule(activeModule, bookId) {
    if (!activeModule || !Array.isArray(activeModule.books)) return null;
    for (var i = 0; i < activeModule.books.length; i++) {
      if (String(activeModule.books[i].id).toUpperCase() === String(bookId).toUpperCase()) {
        return activeModule.books[i];
      }
    }
    return null;
  }

  function resolveReferenceVerses(ref, activeModule) {
    var modBook = findBookInModule(activeModule, ref.bookId);
    if (!modBook || !modBook.chapters) {
      return { available: false, reason: 'book_missing', verses: [] };
    }
    var chapterObj = modBook.chapters[String(ref.chapter)];
    if (!chapterObj) {
      return { available: false, reason: 'chapter_missing', verses: [] };
    }

    var verseNums = Object.keys(chapterObj)
      .map(function (k) { return parseInt(k, 10); })
      .filter(function (n) { return !isNaN(n); })
      .sort(function (a, b) { return a - b; });

    var verses = [];
    for (var i = 0; i < verseNums.length; i++) {
      var vNum = verseNums[i];
      if (vNum >= ref.verseStart && vNum <= ref.verseEnd) {
        verses.push({
          verse: vNum,
          text: String(chapterObj[String(vNum)])
        });
      }
    }

    if (verses.length === 0) {
      return { available: false, reason: 'verse_missing', verses: [], availableVerses: verseNums };
    }

    return {
      available: true,
      verses: verses,
      bookName: modBook.name || (ref.book ? ref.book.name : ref.bookId),
      chapter: ref.chapter,
      verseStart: verses[0].verse,
      verseEnd: verses[verses.length - 1].verse
    };
  }

  function getSearchIndex(activeModule, booksMeta) {
    if (activeModule._searchIndex) {
      return activeModule._searchIndex;
    }
    var list = getBooksMetaList(booksMeta);
    var metaMap = {};
    for (var m = 0; m < list.length; m++) {
      metaMap[list[m].id] = list[m];
    }

    var index = [];
    for (var bi = 0; bi < activeModule.books.length; bi++) {
      var book = activeModule.books[bi];
      var meta = metaMap[String(book.id).toUpperCase()];
      var bookName = book.name || (meta ? meta.name : book.id);
      var chapters = book.chapters || {};
      var chapterKeys = Object.keys(chapters).sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });

      for (var ci = 0; ci < chapterKeys.length; ci++) {
        var chKey = chapterKeys[ci];
        var chObj = chapters[chKey];
        var chNum = parseInt(chKey, 10);
        var verseKeys = Object.keys(chObj).sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });

        for (var vi = 0; vi < verseKeys.length; vi++) {
          var vKey = verseKeys[vi];
          var vNum = parseInt(vKey, 10);
          var rawText = String(chObj[vKey]);
          index.push({
            bookId: book.id,
            bookName: bookName,
            chapter: chNum,
            verse: vNum,
            text: rawText,
            norm: normalizeText(rawText)
          });
        }
      }
    }

    activeModule._searchIndex = index;
    return index;
  }

  function fullTextSearchSingle(query, activeModule, booksMeta, maxResults) {
    var normQuery = normalizeText(query);
    if (!normQuery || normQuery.length < 2) return [];
    if (!activeModule || !Array.isArray(activeModule.books)) return [];

    var tokens = normQuery.split(' ').filter(function (t) { return t.length > 0; });
    if (tokens.length === 0) return [];

    var index = getSearchIndex(activeModule, booksMeta);
    var limit = maxResults || 30;
    var exactResults = [];
    var tokenResults = [];

    for (var i = 0; i < index.length; i++) {
      var entry = index[i];
      var normVerse = entry.norm;
      var exactIdx = normVerse.indexOf(normQuery);

      if (exactIdx !== -1) {
        exactResults.push({
          bookId: entry.bookId,
          bookName: entry.bookName,
          chapter: entry.chapter,
          verseStart: entry.verse,
          verseEnd: entry.verse,
          reference: formatReference(entry.bookName, entry.chapter, entry.verse, entry.verse),
          text: entry.text,
          verses: [{ verse: entry.verse, text: entry.text }],
          score: 100 + (exactIdx === 0 ? 15 : 0)
        });
      } else if (tokens.length > 1 && tokenResults.length < limit) {
        var allFound = true;
        for (var ti = 0; ti < tokens.length; ti++) {
          if (normVerse.indexOf(tokens[ti]) === -1) {
            allFound = false;
            break;
          }
        }
        if (allFound) {
          tokenResults.push({
            bookId: entry.bookId,
            bookName: entry.bookName,
            chapter: entry.chapter,
            verseStart: entry.verse,
            verseEnd: entry.verse,
            reference: formatReference(entry.bookName, entry.chapter, entry.verse, entry.verse),
            text: entry.text,
            verses: [{ verse: entry.verse, text: entry.text }],
            score: 50
          });
        }
      }
    }

    exactResults.sort(function (a, b) {
      return b.score - a.score;
    });

    return exactResults.concat(tokenResults).slice(0, limit);
  }

  function searchBible(rawQuery, activeModule, booksMeta, maxResults) {
    var trimmed = String(rawQuery || '').trim();
    if (!trimmed) {
      return { type: 'empty', results: [], layoutFixed: false, correctedQuery: '' };
    }

    // 1. Try reference parsing first (includes EN->UK layout fix)
    var ref = parseReference(trimmed, booksMeta);
    if (ref) {
      var resolved = resolveReferenceVerses(ref, activeModule);
      var bookName = resolved.bookName || (ref.book ? ref.book.name : ref.bookId);
      var vStart = resolved.available ? resolved.verseStart : ref.verseStart;
      var vEnd = resolved.available ? resolved.verseEnd : ref.verseEnd;
      var refLabel = formatReference(bookName, ref.chapter, vStart, vEnd);
      var combinedText = resolved.verses.map(function (v) { return v.text; }).join(' ');

      return {
        type: 'reference',
        ref: ref,
        bookId: ref.bookId,
        bookName: bookName,
        chapter: ref.chapter,
        verseStart: vStart,
        verseEnd: vEnd,
        reference: refLabel,
        text: combinedText,
        verses: resolved.verses,
        available: resolved.available,
        reason: resolved.reason || null,
        availableVerses: resolved.availableVerses || [],
        layoutFixed: ref.layoutFixed,
        originalQuery: ref.originalQuery,
        correctedQuery: ref.correctedQuery
      };
    }

    // 2. Full-text search
    var textResults = fullTextSearchSingle(trimmed, activeModule, booksMeta, maxResults);
    if (textResults.length > 0) {
      return {
        type: 'text',
        results: textResults,
        layoutFixed: false,
        originalQuery: trimmed,
        correctedQuery: trimmed
      };
    }

    // 3. Fallback: EN->UK layout fix for full-text search
    if (hasLatinLetters(trimmed) || /[,.]/.test(trimmed)) {
      var fixedQuery = fixKeyboardLayout(trimmed);
      if (fixedQuery !== trimmed) {
        var fixedResults = fullTextSearchSingle(fixedQuery, activeModule, booksMeta, maxResults);
        if (fixedResults.length > 0) {
          return {
            type: 'text',
            results: fixedResults,
            layoutFixed: true,
            originalQuery: trimmed,
            correctedQuery: fixedQuery
          };
        }
      }
    }

    return {
      type: 'text',
      results: [],
      layoutFixed: false,
      originalQuery: trimmed,
      correctedQuery: trimmed
    };
  }

  function stepVerse(activeModule, currentSelection, delta) {
    if (!activeModule || !currentSelection || !delta) return null;
    var modBook = findBookInModule(activeModule, currentSelection.bookId);
    if (!modBook || !modBook.chapters) return null;

    var chKeys = Object.keys(modBook.chapters)
      .map(function (k) { return parseInt(k, 10); })
      .filter(function (n) { return !isNaN(n); })
      .sort(function (a, b) { return a - b; });

    var chIdx = chKeys.indexOf(currentSelection.chapter);
    if (chIdx === -1) return null;

    var getVerses = function (chNum) {
      var obj = modBook.chapters[String(chNum)];
      return Object.keys(obj)
        .map(function (k) { return parseInt(k, 10); })
        .filter(function (n) { return !isNaN(n); })
        .sort(function (a, b) { return a - b; });
    };

    var curVerses = getVerses(currentSelection.chapter);
    var anchor = delta > 0
      ? (currentSelection.verseEnd || currentSelection.verseStart)
      : currentSelection.verseStart;
    var vIdx = curVerses.indexOf(anchor);
    if (vIdx === -1) vIdx = 0;

    var targetCh = currentSelection.chapter;
    var targetV;

    if (delta > 0) {
      if (vIdx + 1 < curVerses.length) {
        targetV = curVerses[vIdx + 1];
      } else if (chIdx + 1 < chKeys.length) {
        targetCh = chKeys[chIdx + 1];
        targetV = getVerses(targetCh)[0];
      } else {
        return null;
      }
    } else {
      if (vIdx - 1 >= 0) {
        targetV = curVerses[vIdx - 1];
      } else if (chIdx - 1 >= 0) {
        targetCh = chKeys[chIdx - 1];
        var prevVerses = getVerses(targetCh);
        targetV = prevVerses[prevVerses.length - 1];
      } else {
        return null;
      }
    }

    var text = String(modBook.chapters[String(targetCh)][String(targetV)]);
    var bookName = modBook.name || currentSelection.bookName || currentSelection.bookId;

    return {
      bookId: modBook.id,
      bookName: bookName,
      chapter: targetCh,
      verseStart: targetV,
      verseEnd: targetV,
      reference: formatReference(bookName, targetCh, targetV, targetV),
      verses: [{ verse: targetV, text: text }],
      text: text
    };
  }

  var api = {
    fixKeyboardLayout: fixKeyboardLayout,
    transliterateLatToUk: transliterateLatToUk,
    normalizeText: normalizeText,
    suggestBooks: suggestBooks,
    searchReference: searchReference,
    searchText: searchText,
    parseReference: parseReference,
    formatReference: formatReference,
    searchBible: searchBible,
    stepVerse: stepVerse,
    findBookInModule: findBookInModule
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.ReferenceParser = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
