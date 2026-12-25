'use strict';

var assert = require('assert');
var booksMeta = require('../js/booksMeta.js');
var sampleUk = require('./sample-uk.js');
require('./sample-en.js');
var Parser = require('../js/referenceParser.js');
var bsbMod = (globalThis.BibleApp && globalThis.BibleApp.BUILTIN_MODULES || []).find(function (m) {
  return m.id === 'bsb-full';
});

var passed = 0;
var failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('✓ ' + name);
  } catch (err) {
    failed++;
    console.error('✗ ' + name);
    console.error('  ' + (err && err.message ? err.message : err));
  }
}

test('Парсинг: "ів 3 16" -> Івана 3:16', function () {
  var r = Parser.searchBible('ів 3 16', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.bookId, 'JHN');
  assert.strictEqual(r.chapter, 3);
  assert.strictEqual(r.verseStart, 16);
  assert.strictEqual(r.verseEnd, 16);
  assert.strictEqual(r.layoutFixed, false);
  assert.strictEqual(r.reference, 'Івана 3:16');
});

test('Парсинг: "Ів 3:16-18" -> діапазон 3 вірші', function () {
  var r = Parser.searchBible('Ів 3:16-18', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.verses.length, 3);
  assert.strictEqual(r.reference, 'Івана 3:16–18');
});

test('Парсинг: "1Кор 13:4-7" -> 1 Коринтян 13:4–7', function () {
  var r = Parser.searchBible('1Кор 13:4-7', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.bookId, '1CO');
  assert.strictEqual(r.verses.length, 4);
  assert.strictEqual(r.reference, '1 Коринтян 13:4–7');
});

test('Парсинг: "1кор 13 4" -> 1 Коринтян 13:4', function () {
  var r = Parser.searchBible('1кор 13 4', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.verseStart, 4);
  assert.strictEqual(r.verseEnd, 4);
});

test('Парсинг: "Пс 22:1" -> Псалми 22:1 (Господь — то мій Пастир)', function () {
  var r = Parser.searchBible('Пс 22:1', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.bookId, 'PSA');
  assert.ok(r.text.indexOf('Пастир') !== -1);
});

test('Парсинг: "Ів. 3.16" -> крапки як роздільники', function () {
  var r = Parser.searchBible('Ів. 3.16', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.bookId, 'JHN');
  assert.strictEqual(r.chapter, 3);
  assert.strictEqual(r.verseStart, 16);
});

test('Парсинг: лише розділ "Іс 53" -> Ісаї 53:1', function () {
  var r = Parser.searchBible('Іс 53', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.bookId, 'ISA');
  assert.strictEqual(r.chapter, 53);
  assert.strictEqual(r.verseStart, 1);
});

test('Автовиправлення розкладки: "sd 3 16" -> Івана 3:16', function () {
  var r = Parser.searchBible('sd 3 16', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.layoutFixed, true);
  assert.strictEqual(r.reference, 'Івана 3:16');
});

test('Автовиправлення розкладки: "1rjh 13:4-7" -> 1 Коринтян 13:4–7', function () {
  var r = Parser.searchBible('1rjh 13:4-7', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'reference');
  assert.strictEqual(r.available, true);
  assert.strictEqual(r.layoutFixed, true);
  assert.strictEqual(r.bookId, '1CO');
  assert.strictEqual(r.reference, '1 Коринтян 13:4–7');
});

test('Автовиправлення розкладки для тексту: ",j nfr gjk.,bd" -> Івана 3:16', function () {
  var r = Parser.searchBible(',j nfr gjk.,bd', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'text');
  assert.strictEqual(r.layoutFixed, true);
  assert.ok(r.results.length > 0);
  assert.strictEqual(r.results[0].reference, 'Івана 3:16');
});

test('Повнотекстовий пошук: "бо так полюбив"', function () {
  var r = Parser.searchBible('бо так полюбив', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'text');
  assert.ok(r.results.length > 0);
  assert.strictEqual(r.results[0].reference, 'Івана 3:16');
});

test('Повнотекстовий пошук: "мій пастир"', function () {
  var r = Parser.searchBible('мій пастир', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'text');
  assert.ok(r.results.length > 0);
  assert.strictEqual(r.results[0].reference, 'Псалми 22:1');
});

test('Повнотекстовий пошук: "любов довготерпить"', function () {
  var r = Parser.searchBible('любов довготерпить', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.type, 'text');
  assert.ok(r.results.length > 0);
  assert.strictEqual(r.results[0].reference, '1 Коринтян 13:4');
});

test('Крок вірша: stepVerse (+1 та -1)', function () {
  var cur = { bookId: 'JHN', bookName: 'Івана', chapter: 3, verseStart: 16, verseEnd: 16 };
  var next = Parser.stepVerse(sampleUk, cur, 1);
  assert.ok(next);
  assert.strictEqual(next.reference, 'Івана 3:17');

  var prev = Parser.stepVerse(sampleUk, next, -1);
  assert.ok(prev);
  assert.strictEqual(prev.reference, 'Івана 3:16');
});

test('Крок вірша: перехід через межу розділу (Івана 1:14 -> 3:1)', function () {
  var cur = { bookId: 'JHN', bookName: 'Івана', chapter: 1, verseStart: 14, verseEnd: 14 };
  var next = Parser.stepVerse(sampleUk, cur, 1);
  assert.ok(next);
  assert.strictEqual(next.reference, 'Івана 3:1');
});

test('Російські скорочення: "ин 3 16" -> Івана 3:16', function () {
  var r = Parser.parseReference('ин 3 16', booksMeta.BOOKS_META);
  assert.ok(r);
  assert.strictEqual(r.bookId, 'JHN');
  assert.strictEqual(r.chapter, 3);
  assert.strictEqual(r.verseStart, 16);
});

test('Російські скорочення: "быт 1 1" -> GEN 1:1', function () {
  var r = Parser.parseReference('быт 1 1', booksMeta.BOOKS_META);
  assert.ok(r);
  assert.strictEqual(r.bookId, 'GEN');
  assert.strictEqual(r.chapter, 1);
  assert.strictEqual(r.verseStart, 1);
});

test('Російські скорочення: "откр 21 4" -> REV 21:4', function () {
  var r = Parser.parseReference('откр 21 4', booksMeta.BOOKS_META);
  assert.ok(r);
  assert.strictEqual(r.bookId, 'REV');
  assert.strictEqual(r.chapter, 21);
  assert.strictEqual(r.verseStart, 4);
});

test('Підказки книг: "кор" -> 1CO та 2CO', function () {
  var s = Parser.suggestBooks('кор', booksMeta.BOOKS_META, 5);
  var ids = s.map(function (x) { return x.book.id; });
  assert.ok(ids.indexOf('1CO') !== -1, '1CO має бути в підказках');
  assert.ok(ids.indexOf('2CO') !== -1, '2CO має бути в підказках');
});

test('Підказки книг: "фл" -> PHP та PHM', function () {
  var s = Parser.suggestBooks('фл', booksMeta.BOOKS_META, 6);
  var ids = s.map(function (x) { return x.book.id; });
  assert.ok(ids.indexOf('PHP') !== -1, 'PHP має бути в підказках');
  assert.ok(ids.indexOf('PHM') !== -1, 'PHM має бути в підказках');
});

test('Підказки книг: збіг слова всередині назви "навин" -> JOS', function () {
  var s = Parser.suggestBooks('навин', booksMeta.BOOKS_META, 5);
  assert.ok(s.length > 0);
  assert.strictEqual(s[0].book.id, 'JOS');
});

test('Одруки: "корентян 13 4" -> 1 Коринтян 13:4', function () {
  var r = Parser.searchReference('корентян 13 4', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r.items.length > 0);
  assert.strictEqual(r.items[0].bookId, '1CO');
  assert.strictEqual(r.items[0].chapter, 13);
  assert.strictEqual(r.items[0].verseStart, 4);
});

test('Одруки: "обявленя 21 4" -> REV та "мафвія 5 3" -> MAT', function () {
  var r1 = Parser.searchReference('обявленя 21 4', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r1.items.length > 0);
  assert.strictEqual(r1.items[0].bookId, 'REV');

  var r2 = Parser.searchReference('мафвія 5 3', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r2.items.length > 0);
  assert.strictEqual(r2.items[0].bookId, 'MAT');
});

test('Транслітерація: "iv 3 16", "1kor 13:4-7", "ps 22 1"', function () {
  var r1 = Parser.searchReference('iv 3 16', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r1.items.length > 0);
  assert.strictEqual(r1.items[0].kind, 'verse');
  assert.strictEqual(r1.items[0].bookId, 'JHN');
  assert.strictEqual(r1.items[0].chapter, 3);
  assert.strictEqual(r1.items[0].verseStart, 16);

  var r2 = Parser.searchReference('1kor 13:4-7', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r2.items.length > 0);
  assert.strictEqual(r2.items[0].kind, 'verse');
  assert.strictEqual(r2.items[0].bookId, '1CO');
  assert.strictEqual(r2.items[0].verseEnd, 7);

  var r3 = Parser.searchReference('ps 22 1', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r3.items.length > 0);
  assert.strictEqual(r3.items[0].kind, 'verse');
  assert.strictEqual(r3.items[0].bookId, 'PSA');
});

test('Римські цифри та слова: "I Кор 13 4" та "перше кор 13 4" -> 1CO 13:4', function () {
  var r1 = Parser.searchReference('I Кор 13 4', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r1.items.length > 0);
  assert.strictEqual(r1.items[0].bookId, '1CO');
  assert.strictEqual(r1.items[0].chapter, 13);
  assert.strictEqual(r1.items[0].verseStart, 4);

  var r2 = Parser.searchReference('перше кор 13 4', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r2.items.length > 0);
  assert.strictEqual(r2.items[0].bookId, '1CO');
  assert.strictEqual(r2.items[0].chapter, 13);
  assert.strictEqual(r2.items[0].verseStart, 4);
});

test('Неоднозначна книга з розділом: "кор 13 4" пропонує 1CO 13:4', function () {
  var r = Parser.searchReference('кор 13 4', sampleUk, booksMeta.BOOKS_META);
  assert.ok(r.items.length > 0);
  var ids = r.items.map(function (it) { return it.bookId; });
  assert.ok(ids.indexOf('1CO') !== -1);
  assert.strictEqual(r.items[0].kind, 'verse');
  assert.strictEqual(r.items[0].bookId, '1CO');
});

test('searchReference: автовиправлення розкладки "sd 3 16" -> JHN 3:16', function () {
  var r = Parser.searchReference('sd 3 16', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.layoutFixed, true);
  assert.ok(r.items.length > 0);
  assert.strictEqual(r.items[0].bookId, 'JHN');
  assert.strictEqual(r.items[0].reference, 'Івана 3:16');
});

test('searchText: прямий пошук та розкладка EN->UK', function () {
  var r1 = Parser.searchText('бо так полюбив', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r1.type, 'text');
  assert.strictEqual(r1.layoutFixed, false);
  assert.ok(r1.results.length > 0);
  assert.strictEqual(r1.results[0].reference, 'Івана 3:16');

  var r2 = Parser.searchText(',j nfr gjk.,bd', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r2.type, 'text');
  assert.strictEqual(r2.layoutFixed, true);
  assert.ok(r2.results.length > 0);
  assert.strictEqual(r2.results[0].reference, 'Івана 3:16');
});

test('Без конфлікту аліасів: "1 цар 1 39" -> 1KI (1 Царів)', function () {
  var r = Parser.parseReference('1 цар 1 39', booksMeta.BOOKS_META);
  assert.ok(r);
  assert.strictEqual(r.bookId, '1KI');
  assert.strictEqual(r.chapter, 1);
  assert.strictEqual(r.verseStart, 39);
});

test('Синодальна нумерація: "4 цар 2 1" -> 2KI (2 Царів / 4 Царств)', function () {
  var r = Parser.parseReference('4 цар 2 1', booksMeta.BOOKS_META);
  assert.ok(r);
  assert.strictEqual(r.bookId, '2KI');
  assert.strictEqual(r.chapter, 2);
  assert.strictEqual(r.verseStart, 1);
});

test('EN-розкладка з пунктуацією на початку: ",en 1 1" -> GEN 1:1', function () {
  var r = Parser.searchReference(',en 1 1', sampleUk, booksMeta.BOOKS_META);
  assert.strictEqual(r.layoutFixed, true);
  assert.ok(r.items.length > 0);
  assert.strictEqual(r.items[0].bookId, 'GEN');
  assert.strictEqual(r.items[0].chapter, 1);
  assert.strictEqual(r.items[0].verseStart, 1);
});

test('Англійські посилання: "John 3:16", "Jn 3 16", "1 Cor 13:4-7", "1 Sam 17 45", "Ps 23:1", "Song of Solomon 2:1", "Rev 21:4"', function () {
  var cases = [
    ['John 3:16', 'JHN', 3, 16, 16],
    ['Jn 3 16', 'JHN', 3, 16, 16],
    ['1 Cor 13:4-7', '1CO', 13, 4, 7],
    ['1 Sam 17 45', '1SA', 17, 45, 45],
    ['Ps 23:1', 'PSA', 23, 1, 1],
    ['Song of Solomon 2:1', 'SNG', 2, 1, 1],
    ['Rev 21:4', 'REV', 21, 4, 4]
  ];
  cases.forEach(function (c) {
    var r = Parser.parseReference(c[0], booksMeta.BOOKS_META);
    assert.ok(r, 'Має розпізнати: ' + c[0]);
    assert.strictEqual(r.bookId, c[1], c[0] + ' bookId');
    assert.strictEqual(r.chapter, c[2], c[0] + ' chapter');
    assert.strictEqual(r.verseStart, c[3], c[0] + ' verseStart');
    assert.strictEqual(r.verseEnd, c[4], c[0] + ' verseEnd');
  });
});

test('BSB (зразок) модуль: посилання "1 Cor 13:4-7" та пошук "For God so loved"', function () {
  assert.ok(bsbMod, 'Модуль bsb-full має бути завантажений');
  assert.strictEqual(bsbMod.books.length, 2);

  var refRes = Parser.searchReference('1 Cor 13:4-7', bsbMod, booksMeta.BOOKS_META);
  assert.ok(refRes.items.length > 0);
  assert.strictEqual(refRes.items[0].kind, 'verse');
  assert.strictEqual(refRes.items[0].bookId, '1CO');
  assert.strictEqual(refRes.items[0].reference, '1 Corinthians 13:4–7');
  assert.strictEqual(refRes.items[0].verses.length, 4);

  var txtRes = Parser.searchText('For God so loved', bsbMod, booksMeta.BOOKS_META);
  assert.strictEqual(txtRes.type, 'text');
  assert.ok(txtRes.results.length > 0);
  assert.strictEqual(txtRes.results[0].reference, 'John 3:16');
});

test('Аліаси УБТ/Хоменко/UMT: "йоан 3 16", "матей 5 3", "проповідник 3 1", "притчі 3 5", "второзаконня 6 4"', function () {
  var cases = [
    ['йоан 3 16', 'JHN', 3, 16],
    ['матей 5 3', 'MAT', 5, 3],
    ['проповідник 3 1', 'ECC', 3, 1],
    ['притчі 3 5', 'PRO', 3, 5],
    ['второзаконня 6 4', 'DEU', 6, 4]
  ];
  cases.forEach(function (c) {
    var r = Parser.parseReference(c[0], booksMeta.BOOKS_META);
    assert.ok(r, 'Має розпізнати: ' + c[0]);
    assert.strictEqual(r.bookId, c[1], c[0] + ' bookId');
    assert.strictEqual(r.chapter, c[2], c[0] + ' chapter');
    assert.strictEqual(r.verseStart, c[3], c[0] + ' verseStart');
  });
});

test('Пошук ігнорує знаки наголосу (поча́тку -> початку), не ламаючи ї та й', function () {
  var accentedMod = {
    id: 'accent-test',
    name: 'Accent Test',
    books: [
      {
        id: 'GEN',
        name: 'Буття',
        chapters: {
          '1': {
            '1': 'На поча́тку Бог створив небо та її й землю.'
          }
        }
      }
    ]
  };
  var res = Parser.searchText('початку її', accentedMod, booksMeta.BOOKS_META, 10);
  assert.strictEqual(res.results.length, 1);
  assert.strictEqual(res.results[0].reference, 'Буття 1:1');
  var miss = Parser.searchText('початку іі', accentedMod, booksMeta.BOOKS_META, 10);
  assert.strictEqual(miss.results.length, 0);
});

test('SlideRenderer: мультивірші, розриви, паралельний режим та hasDualNumberDiff', function () {
  var SR = require('../js/slideRenderer.js');
  var multiHtml = SR.buildVerseHtml({
    reference: 'Івана 3:16, 18',
    verses: [
      { verse: 16, text: 'Перший' },
      { verse: 18, text: 'Третій' }
    ],
    translation: 'УБТ'
  }, { dualRefMode: 'bottom-combined' });
  assert.ok(multiHtml.indexOf('verse-gap-ellipsis') !== -1);
  assert.ok(multiHtml.indexOf('verse-num-sup') !== -1);

  var dualSlide = {
    chapter: 3,
    verseStart: 16,
    verseEnd: 17,
    reference: 'Івана 3:16–17',
    translation: 'УБТ',
    verses: [{ verse: 16, text: 'A' }, { verse: 17, text: 'B' }],
    secondary: {
      chapter: 3,
      verse: 16,
      verseEnd: 17,
      reference: 'John 3:16–17',
      translation: 'KJV',
      verses: [{ verse: 16, text: 'X' }, { verse: 17, text: 'Y' }],
      text: 'X Y'
    }
  };
  assert.strictEqual(SR.hasDualNumberDiff(dualSlide), false);
  var dualHtml = SR.buildVerseHtml(dualSlide, { dualRefMode: 'inline-end', showDualTranslation: true });
  assert.ok(dualHtml.indexOf('dual-col-secondary') !== -1);
  assert.ok(dualHtml.indexOf('dual-end-tr') !== -1);
});

console.log('\nРезультат: ' + passed + ' пройдено, ' + failed + ' помилок.');
if (failed > 0) process.exit(1);
