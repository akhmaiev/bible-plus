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

  function detectQueryLanguage(str) {
    var s = String(str || '');
    if (/[іїєґІЇЄҐ]/.test(s)) return 'uk';
    if (/[ыэъёЫЭЪЁ]/.test(s)) return 'ru';
    if (/[а-яА-Я]/.test(s)) return 'cyr';
    if (/[a-zA-Z]/.test(s)) return 'en';
    return '';
  }

  function isEditDist1(a, b) {
    if (!a || !b || a === b) return false;
    var la = a.length;
    var lb = b.length;
    if (Math.abs(la - lb) > 1 || Math.min(la, lb) < 4) return false;

    if (la === lb) {
      var diffs = 0;
      for (var i = 0; i < la; i++) {
        if (a.charAt(i) !== b.charAt(i)) {
          if (i + 1 < la && a.charAt(i) === b.charAt(i + 1) && a.charAt(i + 1) === b.charAt(i)) {
            i++;
            diffs++;
          } else {
            diffs++;
          }
          if (diffs > 1) return false;
        }
      }
      return diffs === 1;
    }

    var sh = la < lb ? a : b;
    var lg = la < lb ? b : a;
    var si = 0;
    var li = 0;
    var skipped = false;
    while (si < sh.length && li < lg.length) {
      if (sh.charAt(si) === lg.charAt(li)) {
        si++;
        li++;
      } else {
        if (skipped) return false;
        skipped = true;
        li++;
      }
    }
    return true;
  }

  function isEditDistAtMost2(a, b) {
    if (!a || !b || a === b) return false;
    var la = a.length;
    var lb = b.length;
    if (Math.abs(la - lb) > 2 || Math.min(la, lb) < 8) return false;

    var prev2 = null;
    var prev = new Array(lb + 1);
    for (var j = 0; j <= lb; j++) prev[j] = j;

    for (var i = 1; i <= la; i++) {
      var cur = new Array(lb + 1);
      for (var k = 0; k <= lb; k++) cur[k] = 99;
      var jMin = Math.max(1, i - 2);
      var jMax = Math.min(lb, i + 2);
      if (i <= 2) cur[0] = i;
      var rowMin = cur[0];
      var ai = a.charAt(i - 1);

      for (var jj = jMin; jj <= jMax; jj++) {
        var cost = ai === b.charAt(jj - 1) ? 0 : 1;
        var del = prev[jj] + 1;
        var ins = cur[jj - 1] + 1;
        var sub = prev[jj - 1] + cost;
        var val = del < ins ? del : ins;
        if (sub < val) val = sub;
        if (i > 1 && jj > 1 && prev2 &&
            ai === b.charAt(jj - 2) && a.charAt(i - 2) === b.charAt(jj - 1)) {
          var trans = prev2[jj - 2] + 1;
          if (trans < val) val = trans;
        }
        cur[jj] = val;
        if (val < rowMin) rowMin = val;
      }

      if (rowMin > 2) return false;
      prev2 = prev;
      prev = cur;
    }

    return prev[lb] <= 2;
  }

  function isFuzzyWordMatch(a, b) {
    if (!a || !b || a === b) return false;
    var minLen = Math.min(a.length, b.length);
    if (minLen < 4) return false;
    if (minLen < 8) return isEditDist1(a, b);
    return isEditDist1(a, b) || isEditDistAtMost2(a, b);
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

  var CYR_STEM_SUFFIXES = [
    'ового', 'ького', 'ського', 'овими', 'увати', 'ться', 'тися',
    'істю', 'остю', 'ості', 'ами', 'ями', 'ими', 'іми', 'ого', 'его',
    'ому', 'ему', 'уть', 'ють', 'ать', 'ять', 'ити', 'ати', 'яти',
    'ючи', 'ачи', 'вши', 'ись', 'ась', 'вся', 'ттю',
    "'ю", "'я", "'ї", "'є", 'ью', 'ою', 'ею', 'єю', 'ий', 'ій', 'ой', 'ей',
    'ах', 'ях', 'ів', 'їв', 'ов', 'ев', 'ём', 'ом', 'ем', 'єм', 'ям', 'ам',
    'их', 'іх', 'им', 'ім', 'ої', 'еї',
    'а', 'я', 'у', 'ю', 'о', 'е', 'є', 'и', 'і', 'ї', 'ы', 'ь', 'й'
  ];

  function stemWord(rawWord) {
    var word = normalizeText(rawWord);
    if (!word || word.length <= 3) return word;

    if (/[а-яіїєґё]/.test(word)) {
      for (var i = 0; i < CYR_STEM_SUFFIXES.length; i++) {
        var suf = CYR_STEM_SUFFIXES[i];
        var minStem = (suf === 'ов' || suf === 'ев') ? 4 : 3;
        if (word.length - suf.length >= minStem &&
            word.slice(word.length - suf.length) === suf) {
          var stem = word.slice(0, word.length - suf.length);
          if (stem.length > 3 && stem.charAt(stem.length - 1) === "'") {
            stem = stem.slice(0, -1);
          }
          return stem;
        }
      }
      return word;
    }

    if (/[a-z]/.test(word)) {
      var enSufs = ['ings', 'ing', 'ies', 'ied', 'es', 'ed', 's'];
      for (var j = 0; j < enSufs.length; j++) {
        var esuf = enSufs[j];
        if (word.length - esuf.length >= 3 &&
            word.slice(word.length - esuf.length) === esuf) {
          var base = word.slice(0, word.length - esuf.length);
          if (esuf === 'ies' || esuf === 'ied') return base + 'y';
          return base;
        }
      }
    }

    return word;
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

  function getEffectiveBooksMeta(booksMeta, activeModule) {
    var base = getBooksMetaList(booksMeta);
    if (!activeModule || !Array.isArray(activeModule.books)) return base;
    var existing = Object.create(null);
    for (var i = 0; i < base.length; i++) {
      existing[String(base[i].id).toUpperCase()] = true;
    }
    var dcList = (global && global.BibleApp && Array.isArray(global.BibleApp.DEUTEROCANON_META))
      ? global.BibleApp.DEUTEROCANON_META
      : [];
    var dcMap = Object.create(null);
    for (var d = 0; d < dcList.length; d++) {
      dcMap[String(dcList[d].id).toUpperCase()] = dcList[d];
    }
    var extras = [];
    for (var bi = 0; bi < activeModule.books.length; bi++) {
      var b = activeModule.books[bi];
      if (!b || !b.id) continue;
      var bid = String(b.id).toUpperCase();
      if (existing[bid]) continue;
      existing[bid] = true;
      var dcMeta = dcMap[bid];
      if (dcMeta) {
        extras.push(dcMeta);
      } else {
        extras.push({
          id: b.id,
          order: 100 + bi,
          name: b.name || b.id,
          shortName: String(b.name || b.id).slice(0, 8),
          testament: 'DC',
          aliases: [String(b.name || '').toLowerCase()]
        });
      }
    }
    return extras.length > 0 ? base.concat(extras) : base;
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
    var effectiveMeta = getEffectiveBooksMeta(booksMeta, activeModule);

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

      var bookMatches = suggestBooks(bookPart, effectiveMeta, 5);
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
    var suggestions = suggestBooks(cleaned, effectiveMeta, maxSuggestions || 8);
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

  function searchText(rawQuery, activeModule, booksMeta, maxResults, opts) {
    var trimmed = String(rawQuery || '').trim();
    if (!trimmed) {
      return { type: 'text', results: [], totalCount: 0, fuzzyMatched: false, layoutFixed: false, originalQuery: '', correctedQuery: '' };
    }

    var strictOpts = Object.assign({}, opts, { fuzzy: false });
    var d1 = fullTextSearchDetailed(trimmed, activeModule, booksMeta, maxResults, strictOpts);
    if (d1.results.length > 0) {
      return {
        type: 'text',
        results: d1.results,
        totalCount: d1.totalCount,
        fuzzyMatched: false,
        layoutFixed: false,
        originalQuery: trimmed,
        correctedQuery: trimmed
      };
    }

    var fixedQuery = '';
    if (hasLatinLetters(trimmed) || /[,.]/.test(trimmed)) {
      fixedQuery = fixKeyboardLayout(trimmed);
      if (fixedQuery && fixedQuery !== trimmed) {
        var dFixed = fullTextSearchDetailed(fixedQuery, activeModule, booksMeta, maxResults, strictOpts);
        if (dFixed.results.length > 0) {
          return {
            type: 'text',
            results: dFixed.results,
            totalCount: dFixed.totalCount,
            fuzzyMatched: false,
            layoutFixed: true,
            originalQuery: trimmed,
            correctedQuery: fixedQuery
          };
        }
      }
    }

    if (!opts || opts.fuzzy !== false) {
      var fuzzyOpts = Object.assign({}, opts, { fuzzy: true, fuzzyOnly: true });
      var dFuzzy = fullTextSearchDetailed(trimmed, activeModule, booksMeta, maxResults, fuzzyOpts);
      if (dFuzzy.results.length > 0) {
        return {
          type: 'text',
          results: dFuzzy.results,
          totalCount: dFuzzy.totalCount,
          fuzzyMatched: true,
          layoutFixed: false,
          originalQuery: trimmed,
          correctedQuery: trimmed
        };
      }
      if (fixedQuery && fixedQuery !== trimmed) {
        var dFixedFuzzy = fullTextSearchDetailed(fixedQuery, activeModule, booksMeta, maxResults, fuzzyOpts);
        if (dFixedFuzzy.results.length > 0) {
          return {
            type: 'text',
            results: dFixedFuzzy.results,
            totalCount: dFixedFuzzy.totalCount,
            fuzzyMatched: true,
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
      totalCount: 0,
      fuzzyMatched: false,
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
            testament: meta ? (meta.testament || '') : '',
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

  function ensureStems(index) {
    if (!index || index.length === 0 || index[0].stemMap) return;
    for (var i = 0; i < index.length; i++) {
      var entry = index[i];
      var map = Object.create(null);
      var rawWords = entry.norm ? entry.norm.split(' ') : [];
      var words = [];
      var stems = [];
      for (var w = 0; w < rawWords.length; w++) {
        var wd = rawWords[w];
        if (!wd) continue;
        map[wd] = true;
        var st = stemWord(wd);
        if (st) map[st] = true;
        words.push(wd);
        stems.push(st);
      }
      entry.words = words;
      entry.stems = stems;
      entry.stemMap = map;
    }
  }

  function computeProximityBonus(entry, tokens, tokenStems, allowFuzzy) {
    if (!entry || !entry.words || tokens.length <= 1) return 0;
    var words = entry.words;
    var stems = entry.stems || [];
    var posLists = [];
    for (var ti = 0; ti < tokens.length; ti++) {
      var tok = tokens[ti];
      var tStem = tokenStems ? tokenStems[ti] : '';
      var list = [];
      for (var wi = 0; wi < words.length; wi++) {
        var w = words[wi];
        var ws = stems[wi] || '';
        if (w.indexOf(tok) !== -1 || (tStem && ws === tStem) ||
            (allowFuzzy && (isFuzzyWordMatch(tok, w) || (tStem && ws && isFuzzyWordMatch(tStem, ws))))) {
          list.push(wi);
        }
      }
      if (list.length === 0) return 0;
      posLists.push(list);
    }

    var bestSpan = 9999;
    var bestInOrder = false;
    if (posLists.length === 2) {
      var aList = posLists[0];
      var bList = posLists[1];
      for (var ai = 0; ai < aList.length; ai++) {
        for (var bi = 0; bi < bList.length; bi++) {
          var sp = Math.abs(bList[bi] - aList[ai]);
          var ord = bList[bi] > aList[ai];
          if (sp < bestSpan || (sp === bestSpan && ord && !bestInOrder)) {
            bestSpan = sp;
            bestInOrder = ord;
          }
        }
      }
    } else {
      var minP = posLists[0][0];
      var maxP = posLists[0][0];
      var prevP = posLists[0][0];
      var ordAll = true;
      for (var k = 1; k < posLists.length; k++) {
        var p = posLists[k][0];
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
        if (p <= prevP) ordAll = false;
        prevP = p;
      }
      bestSpan = maxP - minP;
      bestInOrder = ordAll;
    }

    if (bestSpan <= tokens.length - 1) return bestInOrder ? 30 : 20;
    if (bestSpan <= tokens.length + 2) return bestInOrder ? 18 : 12;
    if (bestSpan <= tokens.length + 6) return bestInOrder ? 8 : 4;
    return 0;
  }

  function makeSearchResultItem(entry, score, matchType) {
    return {
      bookId: entry.bookId,
      bookName: entry.bookName,
      chapter: entry.chapter,
      verseStart: entry.verse,
      verseEnd: entry.verse,
      reference: formatReference(entry.bookName, entry.chapter, entry.verse, entry.verse),
      text: entry.text,
      verses: [{ verse: entry.verse, text: entry.text }],
      score: score,
      matchType: matchType || 'words'
    };
  }

  var SEARCH_STOP_WORDS = {
    'і': 1, 'й': 1, 'та': 1, 'а': 1, 'в': 1, 'у': 1, 'з': 1, 'із': 1, 'зі': 1,
    'чи': 1, 'або': 1, 'бо': 1, 'адже': 1, 'же': 1, 'ж': 1, 'до': 1, 'на': 1,
    'за': 1, 'від': 1, 'про': 1, 'що': 1, 'щоб': 1, 'як': 1, 'це': 1, 'цей': 1,
    'ця': 1, 'ці': 1, 'то': 1, 'той': 1, 'те': 1,
    'и': 1, 'во': 1, 'с': 1, 'со': 1, 'к': 1, 'ко': 1, 'но': 1, 'или': 1,
    'да': 1, 'бы': 1, 'б': 1, 'что': 1, 'чтобы': 1, 'как': 1, 'это': 1,
    'этот': 1, 'эта': 1, 'эти': 1, 'тот': 1,
    'the': 1, 'and': 1, 'of': 1, 'to': 1, 'in': 1, 'a': 1, 'an': 1,
    'for': 1, 'that': 1, 'is': 1, 'it': 1, 'or': 1, 'by': 1, 'as': 1
  };

  function matchesTokenAtBoundary(paddedNorm, tok) {
    if (tok.length <= 3) return paddedNorm.indexOf(' ' + tok) !== -1;
    return paddedNorm.indexOf(tok) !== -1;
  }

  function classifyExactMatch(paddedNorm, entry, normQuery, isSingleWord) {
    if (paddedNorm.indexOf(' ' + normQuery + ' ') !== -1) return 'whole';
    if (paddedNorm.indexOf(' ' + normQuery) !== -1) {
      if (!isSingleWord) return 'prefix';
      var words = entry.words || (entry.norm ? entry.norm.split(' ') : []);
      var qStem = stemWord(normQuery);
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (w && w.indexOf(normQuery) === 0 && w.indexOf("'") === -1 &&
            (w.length <= normQuery.length + 3 || stemWord(w) === normQuery || (qStem && stemWord(w) === qStem))) {
          return 'inflect';
        }
      }
      return 'prefix';
    }
    if (isSingleWord && normQuery.length <= 3) return null;
    return 'sub';
  }

  function fullTextSearchDetailed(query, activeModule, booksMeta, maxResults, opts) {
    var normQuery = normalizeText(query);
    if (!normQuery || normQuery.length < 2) return { results: [], totalCount: 0 };
    if (!activeModule || !Array.isArray(activeModule.books)) return { results: [], totalCount: 0 };

    var tokens = normQuery.split(' ').filter(function (t) { return t.length > 0; });
    if (tokens.length === 0) return { results: [], totalCount: 0 };

    var isSingleWord = tokens.length === 1;
    var contentTokens = tokens.filter(function (t) { return !SEARCH_STOP_WORDS[t]; });
    var activeTokens = (tokens.length >= 2 && contentTokens.length >= 2) ? contentTokens : tokens;

    var useStemming = !opts || opts.stemming !== false;
    var useFuzzy = !opts || opts.fuzzy !== false;
    var fuzzyOnly = !!(opts && opts.fuzzyOnly);
    var scope = (opts && opts.scope) ? opts.scope : 'all';
    var scopeBookId = (opts && opts.bookId) ? String(opts.bookId).toUpperCase() : '';

    var index = getSearchIndex(activeModule, booksMeta);
    if (useStemming || useFuzzy || activeTokens.length > 1) ensureStems(index);

    var limit = maxResults || 30;
    var sortCap = Math.max(200, limit * 4);
    var exactWhole = [];
    var exactInflect = [];
    var exactPrefix = [];
    var exactSub = [];
    var tokenResults = [];
    var stemResults = [];
    var fuzzyResults = [];
    var tokenStems = (useStemming || useFuzzy) ? activeTokens.map(function (t) { return stemWord(t); }) : null;
    var hasFuzzyEligibleToken = false;
    for (var fi = 0; fi < activeTokens.length; fi++) {
      if (activeTokens[fi].length >= 4) {
        hasFuzzyEligibleToken = true;
        break;
      }
    }

    var totalMatched = 0;

    for (var i = 0; i < index.length; i++) {
      var entry = index[i];
      if (scope === 'OT' && entry.testament !== 'OT') continue;
      if (scope === 'NT' && entry.testament !== 'NT') continue;
      if (scope === 'book' && scopeBookId && String(entry.bookId).toUpperCase() !== scopeBookId) continue;

      var normVerse = entry.norm;
      var paddedNorm = ' ' + normVerse + ' ';

      if (!fuzzyOnly) {
        var exactIdx = normVerse.indexOf(normQuery);

        if (exactIdx !== -1) {
          var bucket = classifyExactMatch(paddedNorm, entry, normQuery, isSingleWord);
          if (bucket) {
            totalMatched++;
            if (bucket === 'whole' && exactWhole.length < sortCap) {
              exactWhole.push(makeSearchResultItem(entry, 150 + (exactIdx === 0 ? 10 : 0), 'exact'));
            } else if (bucket === 'inflect' && exactInflect.length < sortCap) {
              exactInflect.push(makeSearchResultItem(entry, 135 + (exactIdx === 0 ? 10 : 0), 'exact'));
            } else if (bucket === 'prefix' && exactPrefix.length < sortCap) {
              exactPrefix.push(makeSearchResultItem(entry, 115 + (exactIdx === 0 ? 10 : 0), 'exact'));
            } else if (bucket === 'sub' && exactSub.length < sortCap) {
              exactSub.push(makeSearchResultItem(entry, 100 + (exactIdx === 0 ? 10 : 0), 'exact'));
            }
            continue;
          }
        }

        var matchedAllSub = false;
        if (activeTokens.length > 1) {
          matchedAllSub = true;
          for (var ti = 0; ti < activeTokens.length; ti++) {
            if (!matchesTokenAtBoundary(paddedNorm, activeTokens[ti])) {
              matchedAllSub = false;
              break;
            }
          }
          if (matchedAllSub) {
            totalMatched++;
            if (tokenResults.length < sortCap) {
              tokenResults.push(makeSearchResultItem(entry, 50 + computeProximityBonus(entry, activeTokens, tokenStems, false), 'words'));
            }
            continue;
          }
        }

        if (useStemming) {
          var stemOk = true;
          for (var si = 0; si < activeTokens.length; si++) {
            var tok = activeTokens[si];
            var st = tokenStems[si];
            if (!matchesTokenAtBoundary(paddedNorm, tok) && !(st && entry.stemMap && entry.stemMap[st])) {
              stemOk = false;
              break;
            }
          }
          if (stemOk) {
            totalMatched++;
            if (stemResults.length < sortCap) {
              stemResults.push(makeSearchResultItem(entry, 25 + computeProximityBonus(entry, activeTokens, tokenStems, false), 'forms'));
            }
          }
        }
      } else if (useFuzzy && hasFuzzyEligibleToken && entry.words && entry.words.length > 0) {
        var fuzzyOk = true;
        for (var qi = 0; qi < activeTokens.length; qi++) {
          var qTok = activeTokens[qi];
          var qSt = tokenStems ? tokenStems[qi] : '';
          if (matchesTokenAtBoundary(paddedNorm, qTok) || (qSt && entry.stemMap && entry.stemMap[qSt])) {
            continue;
          }
          if (qTok.length < 4) {
            fuzzyOk = false;
            break;
          }
          var foundApprox = false;
          for (var wi = 0; wi < entry.words.length; wi++) {
            var w = entry.words[wi];
            var ws = entry.stems ? entry.stems[wi] : '';
            if (isFuzzyWordMatch(qTok, w) || (qSt && ws && isFuzzyWordMatch(qSt, ws))) {
              foundApprox = true;
              break;
            }
          }
          if (!foundApprox) {
            fuzzyOk = false;
            break;
          }
        }
        if (fuzzyOk) {
          totalMatched++;
          if (fuzzyResults.length < sortCap) {
            fuzzyResults.push(makeSearchResultItem(entry, 10 + computeProximityBonus(entry, activeTokens, tokenStems, true), 'fuzzy'));
          }
        }
      }
    }

    var byScore = function (a, b) { return b.score - a.score; };
    exactWhole.sort(byScore);
    exactInflect.sort(byScore);
    exactPrefix.sort(byScore);
    exactSub.sort(byScore);
    tokenResults.sort(byScore);
    stemResults.sort(byScore);
    fuzzyResults.sort(byScore);

    var combined = fuzzyOnly
      ? fuzzyResults
      : exactWhole.concat(exactInflect, exactPrefix, exactSub, tokenResults, stemResults);

    return {
      results: combined.slice(0, limit),
      totalCount: totalMatched
    };
  }

  function fullTextSearchSingle(query, activeModule, booksMeta, maxResults, opts) {
    var d = fullTextSearchDetailed(query, activeModule, booksMeta, maxResults, opts);
    if (d.results.length === 0 && (!opts || opts.fuzzy !== false)) {
      d = fullTextSearchDetailed(query, activeModule, booksMeta, maxResults, Object.assign({}, opts, { fuzzy: true, fuzzyOnly: true }));
    }
    return d.results;
  }

  function searchBible(rawQuery, activeModule, booksMeta, maxResults) {
    var trimmed = String(rawQuery || '').trim();
    if (!trimmed) {
      return { type: 'empty', results: [], layoutFixed: false, correctedQuery: '' };
    }

    // 1. Try reference parsing first (includes EN->UK layout fix)
    var ref = parseReference(trimmed, getEffectiveBooksMeta(booksMeta, activeModule));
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
    stemWord: stemWord,
    detectQueryLanguage: detectQueryLanguage,
    isEditDist1: isEditDist1,
    isFuzzyWordMatch: isFuzzyWordMatch,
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
