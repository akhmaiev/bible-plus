(function (global) {
  'use strict';

  var SAMPLE_EN_MODULE = {
    id: 'bsb-full',
    name: 'Berean Standard Bible (Sample)',
    shortName: 'BSB',
    language: 'en',
    isBuiltin: true,
    books: [
      {
        id: 'JHN',
        name: 'John',
        chapters: {
          '3': {
            '16': 'For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life.',
            '17': 'For God did not send His Son into the world to condemn the world, but to save the world through Him.'
          }
        }
      },
      {
        id: '1CO',
        name: '1 Corinthians',
        chapters: {
          '13': {
            '4': 'Love is patient, love is kind. It does not envy, it does not boast, it is not proud.',
            '5': 'It is not rude, it is not self-seeking, it is not easily angered, it keeps no account of wrongs.',
            '6': 'Love takes no pleasure in evil, but rejoices in the truth.',
            '7': 'It bears all things, believes all things, hopes all things, endures all things.'
          }
        }
      }
    ]
  };

  if (global) {
    global.BibleApp = global.BibleApp || {};
    global.BibleApp.BUILTIN_MODULES = global.BibleApp.BUILTIN_MODULES || [];
    global.BibleApp.BUILTIN_MODULES.push(SAMPLE_EN_MODULE);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SAMPLE_EN_MODULE;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
