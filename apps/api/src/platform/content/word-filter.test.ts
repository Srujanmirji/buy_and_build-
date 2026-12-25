import assert from 'node:assert/strict';
import { test } from 'node:test';

import { citiesStartingWith } from '../../modules/geo/city-names.js';
import { ruleSubcategories } from '../../modules/catalogue/subcategory-rules.js';
import { TYPES } from '../../modules/catalogue/type-rules.js';
import { BadRequestError } from '../http/app-error.js';
import { assertCleanText } from './word-filter.js';

/** Real names, places and building words a filter must never refuse. */
const INNOCENT = [
  'Cockburn Street',
  'Dick Rivers',
  'Hoskote',
  'screwdriver set',
  'cock valve 15 mm',
  'brass ball cock',
  'Kundapur',
  'Lodha Meridian',
  'LED strip light',
  'Bhosale Builders',
  'Chutneyfication',
  'Randhir Kapoor',
  'Sulekere Road',
  'Supriya Sule',
  'Lund and Sons',
  'Tullu pump 0.5 HP',
  'Tulu speaking tenants',
  'gandu makkala hostel',
  'Scunthorpe',
  'Essex Farms',
  'Assam tea',
  'Sussex Grapes, grapeseed oil',
  'bastard file 12 inch',
  'butt hinge',
  'pipe nipple',
  'steel erection contractor',
  'stud wall',
  'garden hoe',
  'house for sale',
  'Dixit Hardware',
  'Gopinath Munde Nagar',
  'B.C. Road, Bantwal',
  '10% choot on cement',
  'gaand-free is not a word here: Gandhi Nagar',
  'theka labour',
  'Kamini Lodge',
  'Shital Plywood',
  'Shittim wood',
  'retarded setting plaster',
  'nude and ivory paint shades',
  'Mr. Hooker, plumber',
  'Chamarajpet 560018',
  'Katwa Road',
  'Nippani bus stand',
  'Plot A55, 455 sq ft, T175 grade',
  'magnum cum laude architect',
  'Please call, randi (Telugu: please come)',
  'Harmony Homes, chinks filled with putty',
  'ಹೊಸಕೋಟೆಯಲ್ಲಿ ಮನೆ ಬಾಡಿಗೆಗೆ ಇದೆ',
  'ಗಂಡು ಮಕ್ಕಳ ವಸತಿ',
  'ಸೂಳೆಕೆರೆ ರಸ್ತೆ',
  'मकान बिक्री के लिए है',
  'भंगिमा स्टूडियो',
  // Surnames, a lake, a crop and codes that only look like a blocked word.
  'Lavde Constructions',
  'Mr Lawde',
  'Al Harami Traders',
  'Haraami Stores',
  'ಸೂಳೆ ಕೆರೆ ಹತ್ತಿರ 2 BHK',
  'rape seed oil',
  'Rape-seed cake, rape seeds, rape seed',
  'T1T5 tube',
  'Lamp T1T50, S1UT5 bracket',
  'Café Résidency, Zoë Müller',
  'Flat 12, Tower B2',
];

const BLOCKED = [
  'fuck this',
  'You FUCKING liar!',
  'what a $hit job',
  'sh1t',
  'b1tch',
  '5lut',
  'ｆｕｃｋ',
  'fu\u200Bck',
  'bhosdike',
  'kya chutiya hai',
  'Madarchod!',
  'sule maga',
  'bolimagane',
  'he is a sulemaga.',
  'randi ka bachcha',
  'free porn here',
  'nigger',
  'मादरचोद',
  'तू चूतिया है',
  'हरामज़ादा',
  'ಸೂಳೆ ಮಗ',
  'ಸೂಳೆಮಗ',
  'ಸೂಳೆ ಮಗನೆ',
  'rape',
  'rape seed rape',
  'rape seedy',
  'lavda',
  'b00bs',
  // A digit stuck on the end, accents, and characters nobody can see.
  'fuck1',
  'fuck2',
  'madarchod1',
  'sh1t99',
  'fúck',
  'fück you',
  'f\u0336u\u0336c\u0336k\u0336',
  'fu\u034Fck',
  'fu\uFE0Fck',
  'fu\u3164ck',
  'चूति\u200Dया',
  'ಬೋಳಿಮಗ',
];

const refused = (value: string) => {
  try {
    assertCleanText({ note: value });
    return false;
  } catch (error) {
    assert.ok(error instanceof BadRequestError);
    return true;
  }
};

test('innocent names, places and building words pass', () => {
  assert.ok(INNOCENT.length >= 40);
  assert.deepEqual(INNOCENT.filter(refused), []);
});

test("the app's own city names and product words pass", () => {
  const words = [
    ...citiesStartingWith('').map((city) => city.name),
    ...'abcdefghijklmnopqrstuvwxyz'
      .split('')
      .flatMap((letter) => citiesStartingWith(letter).map((city) => city.name)),
    ...ruleSubcategories().map((each) => `${each.category} ${each.subcategory}`),
    ...Object.values(TYPES).flatMap((rules) =>
      rules.map(
        // A pattern's own words, without its \b and \s escapes.
        ([slug, name, pattern]) =>
          `${slug} ${name} ${pattern instanceof RegExp ? pattern.source.replace(/\\\w/g, ' ') : ''}`,
      ),
    ),
  ];
  assert.ok(words.length > 50);
  assert.deepEqual(words.filter(refused), []);
});

test('abusive, sexual and hate words are refused, however plainly disguised', () => {
  assert.deepEqual(
    BLOCKED.filter((value) => !refused(value)),
    [],
  );
});

test('the error names the field and never repeats the word', () => {
  assert.throws(
    () =>
      assertCleanText({
        businessName: 'Good Works',
        about: undefined,
        city: null,
        note: 'you bitch',
      }),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestError);
      assert.equal(error.statusCode, 400);
      assert.equal(error.code, 'TEXT_NOT_ALLOWED');
      assert.match(error.detail ?? '', /\bnote\b/);
      assert.doesNotMatch(error.detail ?? '', /bitch/i);
      return true;
    },
  );
  assert.throws(() => assertCleanText({ businessName: 'Porn House' }), /business name/);
});
