(function (global) {
  'use strict';

  var BOOK_GROUPS = {
    pentateuch: { id: 'pentateuch', label: 'П’ятикнижжя', color: '#3b82f6', bg: 'rgba(59,130,246,0.16)', border: 'rgba(59,130,246,0.45)' },
    history: { id: 'history', label: 'Історичні', color: '#8b5cf6', bg: 'rgba(139,92,246,0.16)', border: 'rgba(139,92,246,0.45)' },
    poetry: { id: 'poetry', label: 'Поетичні', color: '#10b981', bg: 'rgba(16,185,129,0.16)', border: 'rgba(16,185,129,0.45)' },
    major_prophets: { id: 'major_prophets', label: 'Великі пророки', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)', border: 'rgba(245,158,11,0.45)' },
    minor_prophets: { id: 'minor_prophets', label: 'Малі пророки', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)', border: 'rgba(245,158,11,0.45)' },
    gospels: { id: 'gospels', label: 'Євангелія', color: '#3b82f6', bg: 'rgba(59,130,246,0.16)', border: 'rgba(59,130,246,0.45)' },
    acts: { id: 'acts', label: 'Дії', color: '#8b5cf6', bg: 'rgba(139,92,246,0.16)', border: 'rgba(139,92,246,0.45)' },
    pauline: { id: 'pauline', label: 'Послання Павла', color: '#10b981', bg: 'rgba(16,185,129,0.16)', border: 'rgba(16,185,129,0.45)' },
    general: { id: 'general', label: 'Соборні послання', color: '#10b981', bg: 'rgba(16,185,129,0.16)', border: 'rgba(16,185,129,0.45)' },
    revelation: { id: 'revelation', label: 'Об’явлення', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)', border: 'rgba(245,158,11,0.45)' }
  };

  var BOOKS_META = [
    // Старий Завіт — П’ятикнижжя
    { id: 'GEN', order: 1, name: 'Буття', shortName: 'Бут', nameRu: 'Бытие', shortRu: 'Быт', nameEn: 'Genesis', shortEn: 'Gen', group: 'pentateuch', testament: 'OT', aliases: ['бут', 'буття', 'быт', 'бытие', 'gen', 'genesis'] },
    { id: 'EXO', order: 2, name: 'Вихід', shortName: 'Вих', nameRu: 'Исход', shortRu: 'Исх', nameEn: 'Exodus', shortEn: 'Exod', group: 'pentateuch', testament: 'OT', aliases: ['вих', 'вихід', 'исх', 'исход', 'exo', 'exodus'] },
    { id: 'LEV', order: 3, name: 'Левит', shortName: 'Лев', nameRu: 'Левит', shortRu: 'Лев', nameEn: 'Leviticus', shortEn: 'Lev', group: 'pentateuch', testament: 'OT', aliases: ['лев', 'левит', 'левіт', 'левіти', 'lev', 'leviticus'] },
    { id: 'NUM', order: 4, name: 'Числа', shortName: 'Чис', nameRu: 'Числа', shortRu: 'Чис', nameEn: 'Numbers', shortEn: 'Num', group: 'pentateuch', testament: 'OT', aliases: ['чис', 'числа', 'num', 'numbers'] },
    { id: 'DEU', order: 5, name: 'Повторення Закону', shortName: 'Повт', nameRu: 'Второзаконие', shortRu: 'Втор', nameEn: 'Deuteronomy', shortEn: 'Deut', group: 'pentateuch', testament: 'OT', aliases: ['повт', 'повторення', 'повторення закону', 'повт закону', 'вт', 'втор', 'второзаконня', 'второзаконие', 'deu', 'deut', 'deuteronomy'] },

    // Історичні
    { id: 'JOS', order: 6, name: 'Ісуса Навина', shortName: 'ІсНав', nameRu: 'Иисуса Навина', shortRu: 'Нав', nameEn: 'Joshua', shortEn: 'Josh', group: 'history', testament: 'OT', aliases: ['існав', 'нав', 'навин', 'ісус навин', 'ісуса навина', 'ииснав', 'иис нав', 'иисуса навина', 'jos', 'joshua'] },
    { id: 'JDG', order: 7, name: 'Суддів', shortName: 'Суд', nameRu: 'Судей', shortRu: 'Суд', nameEn: 'Judges', shortEn: 'Judg', group: 'history', testament: 'OT', aliases: ['суд', 'суддів', 'судді', 'суддя', 'судей', 'суддьи', 'jdg', 'judg', 'judges'] },
    { id: 'RUT', order: 8, name: 'Рут', shortName: 'Рут', nameRu: 'Руфь', shortRu: 'Руф', nameEn: 'Ruth', shortEn: 'Ruth', group: 'history', testament: 'OT', aliases: ['рут', 'руф', 'руфь', 'rut', 'ruth'] },
    { id: '1SA', order: 9, name: '1 Самуїлова', shortName: '1 Сам', nameRu: '1 Царств', shortRu: '1 Цар', nameEn: '1 Samuel', shortEn: '1 Sam', group: 'history', testament: 'OT', aliases: ['1сам', '1 сам', '1 самуїлова', '1самуїлова', '1 самуїла', '1самуїла', '1 самуїл', '1 царств', '1царств', '1самуила', '1sa', '1 sam', '1sam', '1 samuel', '1samuel'] },
    { id: '2SA', order: 10, name: '2 Самуїлова', shortName: '2 Сам', nameRu: '2 Царств', shortRu: '2 Цар', nameEn: '2 Samuel', shortEn: '2 Sam', group: 'history', testament: 'OT', aliases: ['2сам', '2 сам', '2 самуїлова', '2самуїлова', '2 самуїла', '2самуїла', '2 самуїл', '2 царств', '2царств', '2самуила', '2sa', '2 sam', '2sam', '2 samuel', '2samuel'] },
    { id: '1KI', order: 11, name: '1 Царів', shortName: '1 Цар', nameRu: '3 Царств', shortRu: '3 Цар', nameEn: '1 Kings', shortEn: '1 Kgs', group: 'history', testament: 'OT', aliases: ['1цар', '1 цар', '1 царів', '1царів', '3 цар', '3цар', '3 царств', '3царств', '1 царей', '1ki', '1 ki', '1 kgs', '1kgs', '1 kings', '1kings'] },
    { id: '2KI', order: 12, name: '2 Царів', shortName: '2 Цар', nameRu: '4 Царств', shortRu: '4 Цар', nameEn: '2 Kings', shortEn: '2 Kgs', group: 'history', testament: 'OT', aliases: ['2цар', '2 цар', '2 царів', '2царів', '4 цар', '4цар', '4 царств', '4царств', '2 царей', '2ki', '2 ki', '2 kgs', '2kgs', '2 kings', '2kings'] },
    { id: '1CH', order: 13, name: '1 Хронік', shortName: '1 Хр', nameRu: '1 Паралипоменон', shortRu: '1 Пар', nameEn: '1 Chronicles', shortEn: '1 Chr', group: 'history', testament: 'OT', aliases: ['1хр', '1 хр', '1 хронік', '1хронік', '1 пар', '1пар', '1 паралипоменон', '1ch', '1 chr', '1chr', '1 chron', '1chron', '1 chronicles', '1chronicles'] },
    { id: '2CH', order: 14, name: '2 Хронік', shortName: '2 Хр', nameRu: '2 Паралипоменон', shortRu: '2 Пар', nameEn: '2 Chronicles', shortEn: '2 Chr', group: 'history', testament: 'OT', aliases: ['2хр', '2 хр', '2 хронік', '2хронік', '2 пар', '2пар', '2 паралипоменон', '2ch', '2 chr', '2chr', '2 chron', '2chron', '2 chronicles', '2chronicles'] },
    { id: 'EZR', order: 15, name: 'Ездри', shortName: 'Езд', nameRu: 'Ездры', shortRu: 'Езд', nameEn: 'Ezra', shortEn: 'Ezra', group: 'history', testament: 'OT', aliases: ['езд', 'ездри', 'ездра', 'езри', 'езры', 'ezr', 'ezra'] },
    { id: 'NEH', order: 16, name: 'Неемії', shortName: 'Неем', nameRu: 'Неемии', shortRu: 'Неем', nameEn: 'Nehemiah', shortEn: 'Neh', group: 'history', testament: 'OT', aliases: ['неем', 'неемії', 'неемія', 'неємії', 'неємія', 'неемии', 'неемья', 'neh', 'nehemiah'] },
    { id: 'EST', order: 17, name: 'Естер', shortName: 'Ест', nameRu: 'Есфирь', shortRu: 'Есф', nameEn: 'Esther', shortEn: 'Esth', group: 'history', testament: 'OT', aliases: ['ест', 'естер', 'естера', 'есфір', 'есф', 'есфирь', 'есфири', 'est', 'esther'] },

    // Поетичні
    { id: 'JOB', order: 18, name: 'Йова', shortName: 'Йов', nameRu: 'Иова', shortRu: 'Иов', nameEn: 'Job', shortEn: 'Job', group: 'poetry', testament: 'OT', aliases: ['йов', 'йова', 'іов', 'иов', 'иова', 'job'] },
    { id: 'PSA', order: 19, name: 'Псалми', shortName: 'Пс', nameRu: 'Псалтирь', shortRu: 'Пс', nameEn: 'Psalms', shortEn: 'Ps', group: 'poetry', testament: 'OT', aliases: ['пс', 'псал', 'псалом', 'псалми', 'псалмів', 'псалтир', 'псалтирь', 'псалмов', 'psa', 'ps', 'psalm', 'psalms'] },
    { id: 'PRO', order: 20, name: 'Приповісті', shortName: 'Прип', nameRu: 'Притчи', shortRu: 'Притч', nameEn: 'Proverbs', shortEn: 'Prov', group: 'poetry', testament: 'OT', aliases: ['прип', 'припов', 'приповісті', 'приповістей', 'приповість', 'приповідки', 'приповідок', 'приказки', 'приказок', 'пр', 'притч', 'притчі', 'притчи', 'притчей', 'pro', 'prov', 'proverbs'] },
    { id: 'ECC', order: 21, name: 'Екклезіяст', shortName: 'Еккл', nameRu: 'Екклесиаст', shortRu: 'Еккл', nameEn: 'Ecclesiastes', shortEn: 'Eccl', group: 'poetry', testament: 'OT', aliases: ['еккл', 'екк', 'екклезіяст', 'еклезіаст', 'еклезіаста', 'екклезіаст', 'проповідник', 'екклесиаст', 'екклезиаст', 'проп', 'ecc', 'ecclesiastes'] },
    { id: 'SNG', order: 22, name: 'Пісня над піснями', shortName: 'Пісн', nameRu: 'Песнь Песней', shortRu: 'Песн', nameEn: 'Song of Solomon', shortEn: 'Song', group: 'poetry', testament: 'OT', aliases: ['пісн', 'пісня', 'пісня пісень', 'пісня над піснями', 'пнп', 'песн', 'песнь', 'песнь песней', 'sng', 'song', 'song of solomon', 'song of songs', 'sos'] },

    // Великі пророки
    { id: 'ISA', order: 23, name: 'Ісаї', shortName: 'Іс', nameRu: 'Исаия', shortRu: 'Ис', nameEn: 'Isaiah', shortEn: 'Isa', group: 'major_prophets', testament: 'OT', aliases: ['іс', 'ісаї', 'ісая', 'ис', 'исаия', 'исаии', 'isa', 'isaiah'] },
    { id: 'JER', order: 24, name: 'Єремії', shortName: 'Єр', nameRu: 'Иеремия', shortRu: 'Иер', nameEn: 'Jeremiah', shortEn: 'Jer', group: 'major_prophets', testament: 'OT', aliases: ['єр', 'єремії', 'єремія', 'иер', 'иеремия', 'иеремии', 'jer', 'jeremiah'] },
    { id: 'LAM', order: 25, name: 'Плач Єремії', shortName: 'Плач', nameRu: 'Плач Иеремии', shortRu: 'Плач', nameEn: 'Lamentations', shortEn: 'Lam', group: 'major_prophets', testament: 'OT', aliases: ['плач', 'плач єремії', 'плач иеремии', 'lam', 'lamentations'] },
    { id: 'EZK', order: 26, name: 'Єзекіїля', shortName: 'Єз', nameRu: 'Иезекииль', shortRu: 'Иез', nameEn: 'Ezekiel', shortEn: 'Ezek', group: 'major_prophets', testament: 'OT', aliases: ['єз', 'єзек', 'єзекіїля', 'єзекіїль', 'єзекиїль', 'єзекііль', 'иез', 'иезекииль', 'иезекииля', 'ezk', 'ezek', 'ezekiel'] },
    { id: 'DAN', order: 27, name: 'Даниїла', shortName: 'Дан', nameRu: 'Даниил', shortRu: 'Дан', nameEn: 'Daniel', shortEn: 'Dan', group: 'major_prophets', testament: 'OT', aliases: ['дан', 'даниїла', 'даниїл', 'даниил', 'даниила', 'dan', 'daniel'] },

    // Малі пророки
    { id: 'HOS', order: 28, name: 'Осії', shortName: 'Ос', nameRu: 'Осия', shortRu: 'Ос', nameEn: 'Hosea', shortEn: 'Hos', group: 'minor_prophets', testament: 'OT', aliases: ['ос', 'осії', 'осія', 'осия', 'осии', 'hos', 'hosea'] },
    { id: 'JOL', order: 29, name: 'Йоіла', shortName: 'Йоіл', nameRu: 'Иоиль', shortRu: 'Иоил', nameEn: 'Joel', shortEn: 'Joel', group: 'minor_prophets', testament: 'OT', aliases: ['йоіл', 'йоіла', 'йоїл', 'йоїла', 'иоил', 'иоиль', 'иоиля', 'jol', 'joel'] },
    { id: 'AMO', order: 30, name: 'Амоса', shortName: 'Ам', nameRu: 'Амос', shortRu: 'Ам', nameEn: 'Amos', shortEn: 'Amos', group: 'minor_prophets', testament: 'OT', aliases: ['ам', 'амоса', 'амос', 'amo', 'amos'] },
    { id: 'OBA', order: 31, name: 'Авдія', shortName: 'Авд', nameRu: 'Авдий', shortRu: 'Авд', nameEn: 'Obadiah', shortEn: 'Obad', group: 'minor_prophets', testament: 'OT', aliases: ['авд', 'авдія', 'авдій', 'овдій', 'овдія', 'авдий', 'авдия', 'оба', 'oba', 'obadiah'] },
    { id: 'JON', order: 32, name: 'Йони', shortName: 'Йон', nameRu: 'Иона', shortRu: 'Ион', nameEn: 'Jonah', shortEn: 'Jonah', group: 'minor_prophets', testament: 'OT', aliases: ['йон', 'йони', 'йона', 'ион', 'иона', 'ионы', 'jon', 'jonah'] },
    { id: 'MIC', order: 33, name: 'Михея', shortName: 'Мих', nameRu: 'Михей', shortRu: 'Мих', nameEn: 'Micah', shortEn: 'Mic', group: 'minor_prophets', testament: 'OT', aliases: ['мих', 'михея', 'михей', 'міхея', 'міхей', 'mic', 'micah'] },
    { id: 'NAM', order: 34, name: 'Наума', shortName: 'Наум', nameRu: 'Наум', shortRu: 'Наум', nameEn: 'Nahum', shortEn: 'Nah', group: 'minor_prophets', testament: 'OT', aliases: ['наум', 'наума', 'нам', 'nam', 'nah', 'nahum'] },
    { id: 'HAB', order: 35, name: 'Авакума', shortName: 'Ав', nameRu: 'Аввакум', shortRu: 'Авв', nameEn: 'Habakkuk', shortEn: 'Hab', group: 'minor_prophets', testament: 'OT', aliases: ['ав', 'авв', 'авак', 'авакума', 'авакум', 'аввакум', 'аввакума', 'hab', 'habakkuk'] },
    { id: 'ZEP', order: 36, name: 'Софонії', shortName: 'Соф', nameRu: 'Софония', shortRu: 'Соф', nameEn: 'Zephaniah', shortEn: 'Zeph', group: 'minor_prophets', testament: 'OT', aliases: ['соф', 'софонії', 'софонія', 'софония', 'софонии', 'zep', 'zeph', 'zephaniah'] },
    { id: 'HAG', order: 37, name: 'Огія', shortName: 'Ог', nameRu: 'Аггей', shortRu: 'Агг', nameEn: 'Haggai', shortEn: 'Hag', group: 'minor_prophets', testament: 'OT', aliases: ['ог', 'огія', 'огій', 'аг', 'агг', 'аггей', 'аггея', 'hag', 'haggai'] },
    { id: 'ZEC', order: 38, name: 'Захарії', shortName: 'Зах', nameRu: 'Захария', shortRu: 'Зах', nameEn: 'Zechariah', shortEn: 'Zech', group: 'minor_prophets', testament: 'OT', aliases: ['зах', 'захарії', 'захарія', 'захария', 'захарии', 'zec', 'zech', 'zechariah'] },
    { id: 'MAL', order: 39, name: 'Малахії', shortName: 'Мал', nameRu: 'Малахия', shortRu: 'Мал', nameEn: 'Malachi', shortEn: 'Mal', group: 'minor_prophets', testament: 'OT', aliases: ['мал', 'малахії', 'малахія', 'малахия', 'малахии', 'mal', 'malachi'] },

    // Новий Завіт — Євангелія
    { id: 'MAT', order: 40, name: 'Матвія', shortName: 'Мт', nameRu: 'Матфея', shortRu: 'Мф', nameEn: 'Matthew', shortEn: 'Matt', group: 'gospels', testament: 'NT', aliases: ['мт', 'мат', 'матв', 'матвія', 'матвій', 'матей', 'матея', 'мф', 'матф', 'матфея', 'матфей', 'mat', 'mt', 'matt', 'matthew'] },
    { id: 'MRK', order: 41, name: 'Марка', shortName: 'Мр', nameRu: 'Марка', shortRu: 'Мк', nameEn: 'Mark', shortEn: 'Mark', group: 'gospels', testament: 'NT', aliases: ['мр', 'мк', 'мар', 'марка', 'марко', 'марк', 'mrk', 'mk', 'mark'] },
    { id: 'LUK', order: 42, name: 'Луки', shortName: 'Лк', nameRu: 'Луки', shortRu: 'Лк', nameEn: 'Luke', shortEn: 'Luke', group: 'gospels', testament: 'NT', aliases: ['лк', 'лук', 'луки', 'лука', 'luk', 'lk', 'luke'] },
    { id: 'JHN', order: 43, name: 'Івана', shortName: 'Ів', nameRu: 'Иоанна', shortRu: 'Ин', nameEn: 'John', shortEn: 'John', group: 'gospels', testament: 'NT', aliases: ['ів', 'ін', 'іван', 'івана', 'йоан', 'йоана', 'іоан', 'іоана', 'іоанн', 'іоанна', 'ин', 'иоан', 'иоанн', 'иоанна', 'jhn', 'jn', 'john'] },

    // Дії
    { id: 'ACT', order: 44, name: 'Дії Апостолів', shortName: 'Дії', nameRu: 'Деяния', shortRu: 'Деян', nameEn: 'Acts', shortEn: 'Acts', group: 'acts', testament: 'NT', aliases: ['дії', 'діян', 'діяння', 'діянь', 'дії апостолів', 'деян', 'деяния', 'act', 'acts'] },

    // Послання Павла
    { id: 'ROM', order: 45, name: 'Римлян', shortName: 'Рим', nameRu: 'Римлянам', shortRu: 'Рим', nameEn: 'Romans', shortEn: 'Rom', group: 'pauline', testament: 'NT', aliases: ['рим', 'римл', 'римлян', 'римлянам', 'до римлян', 'к римлянам', 'rom', 'romans'] },
    { id: '1CO', order: 46, name: '1 Коринтян', shortName: '1 Кор', nameRu: '1 Коринфянам', shortRu: '1 Кор', nameEn: '1 Corinthians', shortEn: '1 Cor', group: 'pauline', testament: 'NT', aliases: ['1кор', '1 кор', '1 коринтян', '1коринтян', '1 коринтянам', '1-е кор', '1 коринфян', '1коринфян', '1co', '1 cor', '1cor', '1 corinthians', '1corinthians'] },
    { id: '2CO', order: 47, name: '2 Коринтян', shortName: '2 Кор', nameRu: '2 Коринфянам', shortRu: '2 Кор', nameEn: '2 Corinthians', shortEn: '2 Cor', group: 'pauline', testament: 'NT', aliases: ['2кор', '2 кор', '2 коринтян', '2коринтян', '2 коринтянам', '2-е кор', '2 коринфян', '2коринфян', '2co', '2 cor', '2cor', '2 corinthians', '2corinthians'] },
    { id: 'GAL', order: 48, name: 'Галатів', shortName: 'Гал', nameRu: 'Галатам', shortRu: 'Гал', nameEn: 'Galatians', shortEn: 'Gal', group: 'pauline', testament: 'NT', aliases: ['гал', 'галат', 'галатів', 'галатам', 'галатов', 'gal', 'galatians'] },
    { id: 'EPH', order: 49, name: 'Ефесян', shortName: 'Еф', nameRu: 'Ефесянам', shortRu: 'Еф', nameEn: 'Ephesians', shortEn: 'Eph', group: 'pauline', testament: 'NT', aliases: ['еф', 'ефес', 'ефесян', 'ефесянам', 'eph', 'ephesians'] },
    { id: 'PHP', order: 50, name: 'Филип’ян', shortName: 'Флп', nameRu: 'Филиппийцам', shortRu: 'Флп', nameEn: 'Philippians', shortEn: 'Phil', group: 'pauline', testament: 'NT', aliases: ['флп', 'фил', 'филип', 'филипян', 'филип’ян', 'філ', 'філип', 'філипян', 'філіпян', 'філип’ян', 'филиппийцев', 'php', 'phil', 'philippians'] },
    { id: 'COL', order: 51, name: 'Колосян', shortName: 'Кол', nameRu: 'Колоссянам', shortRu: 'Кол', nameEn: 'Colossians', shortEn: 'Col', group: 'pauline', testament: 'NT', aliases: ['кол', 'колос', 'колосян', 'колосянам', 'колоссян', 'col', 'colossians'] },
    { id: '1TH', order: 52, name: '1 Солунян', shortName: '1 Сол', nameRu: '1 Фессалоникийцам', shortRu: '1 Фес', nameEn: '1 Thessalonians', shortEn: '1 Thess', group: 'pauline', testament: 'NT', aliases: ['1сол', '1 сол', '1 солунян', '1солунян', '1фес', '1 фес', '1 фессалонікійців', '1 фессалоникийцам', '1th', '1 thess', '1thess', '1 thessalonians', '1thessalonians'] },
    { id: '2TH', order: 53, name: '2 Солунян', shortName: '2 Сол', nameRu: '2 Фессалоникийцам', shortRu: '2 Фес', nameEn: '2 Thessalonians', shortEn: '2 Thess', group: 'pauline', testament: 'NT', aliases: ['2сол', '2 сол', '2 солунян', '2солунян', '2фес', '2 фес', '2 фессалонікійців', '2 фессалоникийцам', '2th', '2 thess', '2thess', '2 thessalonians', '2thessalonians'] },
    { id: '1TI', order: 54, name: '1 Тимофія', shortName: '1 Тим', nameRu: '1 Тимофею', shortRu: '1 Тим', nameEn: '1 Timothy', shortEn: '1 Tim', group: 'pauline', testament: 'NT', aliases: ['1тим', '1 тим', '1 тимофія', '1тимофія', '1тимотея', '1тимот', '1тимофея', '1ti', '1 tim', '1tim', '1 timothy', '1timothy'] },
    { id: '2TI', order: 55, name: '2 Тимофія', shortName: '2 Тим', nameRu: '2 Тимофею', shortRu: '2 Тим', nameEn: '2 Timothy', shortEn: '2 Tim', group: 'pauline', testament: 'NT', aliases: ['2тим', '2 тим', '2 тимофія', '2тимофія', '2тимотея', '2тимот', '2тимофея', '2ti', '2 tim', '2tim', '2 timothy', '2timothy'] },
    { id: 'TIT', order: 56, name: 'Тита', shortName: 'Тит', nameRu: 'Титу', shortRu: 'Тит', nameEn: 'Titus', shortEn: 'Titus', group: 'pauline', testament: 'NT', aliases: ['тит', 'тита', 'титу', 'tit', 'titus'] },
    { id: 'PHM', order: 57, name: 'Филимона', shortName: 'Флм', nameRu: 'Филимону', shortRu: 'Флм', nameEn: 'Philemon', shortEn: 'Phlm', group: 'pauline', testament: 'NT', aliases: ['флм', 'филимон', 'филимона', 'філимона', 'филимону', 'phm', 'phlm', 'philem', 'philemon'] },

    // Соборні послання
    { id: 'HEB', order: 58, name: 'Євреїв', shortName: 'Євр', nameRu: 'Евреям', shortRu: 'Евр', nameEn: 'Hebrews', shortEn: 'Heb', group: 'general', testament: 'NT', aliases: ['євр', 'євреїв', 'євреям', 'евр', 'евреев', 'евреям', 'heb', 'hebrews'] },
    { id: 'JAS', order: 59, name: 'Якова', shortName: 'Як', nameRu: 'Иакова', shortRu: 'Иак', nameEn: 'James', shortEn: 'Jas', group: 'general', testament: 'NT', aliases: ['як', 'яков', 'якова', 'яків', 'иак', 'иаков', 'иакова', 'jas', 'jam', 'james'] },
    { id: '1PE', order: 60, name: '1 Петра', shortName: '1 Пет', nameRu: '1 Петра', shortRu: '1 Пет', nameEn: '1 Peter', shortEn: '1 Pet', group: 'general', testament: 'NT', aliases: ['1пет', '1 пет', '1 петра', '1петра', '1п', '1петр', '1pe', '1 pet', '1pet', '1 peter', '1peter'] },
    { id: '2PE', order: 61, name: '2 Петра', shortName: '2 Пет', nameRu: '2 Петра', shortRu: '2 Пет', nameEn: '2 Peter', shortEn: '2 Pet', group: 'general', testament: 'NT', aliases: ['2пет', '2 пет', '2 петра', '2петра', '2п', '2петр', '2pe', '2 pet', '2pet', '2 peter', '2peter'] },
    { id: '1JN', order: 62, name: '1 Івана', shortName: '1 Ів', nameRu: '1 Иоанна', shortRu: '1 Ин', nameEn: '1 John', shortEn: '1 John', group: 'general', testament: 'NT', aliases: ['1ів', '1 ів', '1 ін', '1ін', '1 івана', '1івана', '1 іоана', '1ин', '1 ин', '1 иоанна', '1jn', '1 jn', '1 john', '1john'] },
    { id: '2JN', order: 63, name: '2 Івана', shortName: '2 Ів', nameRu: '2 Иоанна', shortRu: '2 Ин', nameEn: '2 John', shortEn: '2 John', group: 'general', testament: 'NT', aliases: ['2ів', '2 ів', '2 ін', '2ін', '2 івана', '2івана', '2 іоана', '2ин', '2 ин', '2 иоанна', '2jn', '2 jn', '2 john', '2john'] },
    { id: '3JN', order: 64, name: '3 Івана', shortName: '3 Ів', nameRu: '3 Иоанна', shortRu: '3 Ин', nameEn: '3 John', shortEn: '3 John', group: 'general', testament: 'NT', aliases: ['3ів', '3 ів', '3 ін', '3ін', '3 івана', '3івана', '3 іоана', '3ин', '3 ин', '3 иоанна', '3jn', '3 jn', '3 john', '3john'] },
    { id: 'JUD', order: 65, name: 'Юди', shortName: 'Юд', nameRu: 'Иуды', shortRu: 'Иуд', nameEn: 'Jude', shortEn: 'Jude', group: 'general', testament: 'NT', aliases: ['юд', 'юди', 'юда', 'иуд', 'иуда', 'иуды', 'jud', 'jude'] },

    // Об’явлення
    { id: 'REV', order: 66, name: 'Об’явлення', shortName: 'Об', nameRu: 'Откровение', shortRu: 'Откр', nameEn: 'Revelation', shortEn: 'Rev', group: 'revelation', testament: 'NT', aliases: ['об', 'обяв', 'обявл', 'обявлення', 'об’явлення', 'одкр', 'одкровення', 'апок', 'апокаліпсис', 'апокалипсис', 'откр', 'откров', 'откровение', 'откровения', 'rev', 'revelation'] }
  ];

  var DEUTEROCANON_META = [
    { id: 'TOB', order: 67, name: 'Товита', shortName: 'Тов', nameRu: 'Товит', shortRu: 'Тов', nameEn: 'Tobit', shortEn: 'Tob', group: 'history', testament: 'DC', aliases: ['тов', 'товит', 'товіт', 'товита', 'тобіт', 'tob', 'tobit'] },
    { id: 'JDT', order: 68, name: 'Юдити', shortName: 'Юдит', nameRu: 'Иудифь', shortRu: 'Иуд', nameEn: 'Judith', shortEn: 'Jdt', group: 'history', testament: 'DC', aliases: ['юдит', 'юдити', 'юдита', 'иудифь', 'иудифи', 'jdt', 'judith'] },
    { id: 'ESG', order: 69, name: 'Додатки до Естер', shortName: 'Ест+', nameRu: 'Дополнения к Есфири', shortRu: 'Есф+', nameEn: 'Additions to Esther', shortEn: 'AddEsth', group: 'history', testament: 'DC', aliases: ['esg', 'addesth', 'додатки до естер'] },
    { id: 'WIS', order: 70, name: 'Мудрости Соломона', shortName: 'Мудр', nameRu: 'Премудрости Соломона', shortRu: 'Прем', nameEn: 'Wisdom of Solomon', shortEn: 'Wis', group: 'poetry', testament: 'DC', aliases: ['мудр', 'мудрости', 'мудрості', 'мудрость', 'прем', 'премудрости', 'премудрость', 'wis', 'wisdom'] },
    { id: 'SIR', order: 71, name: 'Сираха', shortName: 'Сир', nameRu: 'Сирах', shortRu: 'Сир', nameEn: 'Sirach', shortEn: 'Sir', group: 'poetry', testament: 'DC', aliases: ['сир', 'сирах', 'сираха', 'сірах', 'ісус син сираха', 'sir', 'sirach', 'ecclesiasticus'] },
    { id: 'BAR', order: 72, name: 'Варуха', shortName: 'Вар', nameRu: 'Варух', shortRu: 'Вар', nameEn: 'Baruch', shortEn: 'Bar', group: 'major_prophets', testament: 'DC', aliases: ['вар', 'варух', 'варуха', 'bar', 'baruch'] },
    { id: 'LJE', order: 73, name: 'Лист Єремії', shortName: 'Л.Єр', nameRu: 'Послание Иеремии', shortRu: 'Посл.Иер', nameEn: 'Letter of Jeremiah', shortEn: 'EpJer', group: 'major_prophets', testament: 'DC', aliases: ['лєр', 'лист єремії', 'послание иеремии', 'lje', 'epjer'] },
    { id: '1MA', order: 74, name: '1 Макавеїв', shortName: '1 Мак', nameRu: '1 Маккавейская', shortRu: '1 Мак', nameEn: '1 Maccabees', shortEn: '1 Macc', group: 'history', testament: 'DC', aliases: ['1мак', '1 мак', '1 макавеїв', '1 маккавеїв', '1 маккавейская', '1ma', '1 macc', '1macc', '1 maccabees'] },
    { id: '2MA', order: 75, name: '2 Макавеїв', shortName: '2 Мак', nameRu: '2 Маккавейская', shortRu: '2 Мак', nameEn: '2 Maccabees', shortEn: '2 Macc', group: 'history', testament: 'DC', aliases: ['2мак', '2 мак', '2 макавеїв', '2 маккавеїв', '2 маккавейская', '2ma', '2 macc', '2macc', '2 maccabees'] },
    { id: '3MA', order: 76, name: '3 Макавеїв', shortName: '3 Мак', nameRu: '3 Маккавейская', shortRu: '3 Мак', nameEn: '3 Maccabees', shortEn: '3 Macc', group: 'history', testament: 'DC', aliases: ['3мак', '3 мак', '3 макавеїв', '3 маккавеїв', '3 маккавейская', '3ma', '3 macc', '3macc', '3 maccabees'] },
    { id: '1ES', order: 77, name: '2 Ездри', shortName: '2 Езд', nameRu: '2 Ездры', shortRu: '2 Езд', nameEn: '1 Esdras', shortEn: '1 Esd', group: 'history', testament: 'DC', aliases: ['2езд', '2 езд', '2 ездри', '2 ездры', '1es', '1 esd', '1esd', '1 esdras'] },
    { id: '2ES', order: 78, name: '3 Ездри', shortName: '3 Езд', nameRu: '3 Ездры', shortRu: '3 Езд', nameEn: '2 Esdras', shortEn: '2 Esd', group: 'history', testament: 'DC', aliases: ['3езд', '3 езд', '3 ездри', '3 ездры', '2es', '2 esd', '2esd', '2 esdras'] },
    { id: 'MAN', order: 79, name: 'Молитва Манасії', shortName: 'Ман', nameRu: 'Молитва Манассии', shortRu: 'Ман', nameEn: 'Prayer of Manasseh', shortEn: 'PrMan', group: 'poetry', testament: 'DC', aliases: ['ман', 'манасії', 'молитва манасії', 'молитва манассии', 'man', 'prman'] },
    { id: 'DAG', order: 80, name: 'Додатки до Даниїла', shortName: 'Дан+', nameRu: 'Дополнения к Даниилу', shortRu: 'Дан+', nameEn: 'Additions to Daniel', shortEn: 'AddDan', group: 'major_prophets', testament: 'DC', aliases: ['dag', 'adddan', 'додатки до даниїла'] }
  ];

  var BOOKS_BY_ID = {};
  for (var i = 0; i < BOOKS_META.length; i++) {
    BOOKS_BY_ID[BOOKS_META[i].id] = BOOKS_META[i];
  }
  for (var j = 0; j < DEUTEROCANON_META.length; j++) {
    BOOKS_BY_ID[DEUTEROCANON_META[j].id] = DEUTEROCANON_META[j];
  }

  function getBookById(id) {
    return BOOKS_BY_ID[String(id || '').toUpperCase()] || null;
  }

  function getCanonicalBookNames(bookMeta, lang) {
    if (!bookMeta) return { name: '', shortName: '' };
    var l = String(lang || '').toLowerCase();
    if (l === 'ru') {
      return {
        name: bookMeta.nameRu || bookMeta.name,
        shortName: bookMeta.shortRu || bookMeta.shortName
      };
    }
    if (l === 'en') {
      return {
        name: bookMeta.nameEn || bookMeta.name,
        shortName: bookMeta.shortEn || bookMeta.shortName
      };
    }
    return {
      name: bookMeta.name,
      shortName: bookMeta.shortName
    };
  }

  var api = {
    BOOK_GROUPS: BOOK_GROUPS,
    BOOKS_META: BOOKS_META,
    DEUTEROCANON_META: DEUTEROCANON_META,
    BOOKS_BY_ID: BOOKS_BY_ID,
    getBookById: getBookById,
    getCanonicalBookNames: getCanonicalBookNames
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.BOOK_GROUPS = BOOK_GROUPS;
    global.BibleApp.BOOKS_META = BOOKS_META;
    global.BibleApp.DEUTEROCANON_META = DEUTEROCANON_META;
    global.BibleApp.BOOKS_BY_ID = BOOKS_BY_ID;
    global.BibleApp.getBookById = getBookById;
    global.BibleApp.getCanonicalBookNames = getCanonicalBookNames;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
