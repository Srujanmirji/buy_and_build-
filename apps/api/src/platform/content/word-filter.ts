import { BadRequestError } from '../http/app-error.js';

/**
 * Clearly abusive, sexual and hate words (Apple guideline 1.2 asks for a way to filter
 * objectionable content). Kept short on purpose: a word that is also a name, a place or a
 * building term stays off (bastard file, cock valve, Tullu pump, gandu as Kannada for male,
 * Sule in either script, Lund, Katwa, Lavde, Lawde, Harami,
 * "randi" alone as a given name and Telugu for "please come", "choot" for a discount, "nude" shades).
 */
// ponytail: whole words only; spaced or repeated letters and new slang get through. Reports
// and moderation catch those; move to a moderation service if they become common.
const BLOCKED = [
  // English
  'fuck',
  'fucks',
  'fucked',
  'fucker',
  'fuckers',
  'fucking',
  'fuckin',
  'motherfucker',
  'motherfuckers',
  'motherfucking',
  'shit',
  'shits',
  'shitty',
  'bullshit',
  'bitch',
  'bitches',
  'cunt',
  'cunts',
  'asshole',
  'assholes',
  'arsehole',
  'arseholes',
  'dickhead',
  'dickheads',
  'cocksucker',
  'cocksuckers',
  'wanker',
  'wankers',
  'twat',
  'twats',
  'pussy',
  'whore',
  'whores',
  'slut',
  'sluts',
  'porn',
  'porno',
  'pornography',
  'blowjob',
  'blowjobs',
  'handjob',
  'dildo',
  'dildos',
  'boobs',
  'tits',
  'rape',
  'raped',
  'rapist',
  'rapists',
  'pedophile',
  'paedophile',
  'nigger',
  'niggers',
  'nigga',
  'niggas',
  'faggot',
  'faggots',
  // Hindi, romanised
  'madarchod',
  'maderchod',
  'madharchod',
  'behenchod',
  'bhenchod',
  'bahenchod',
  'behanchod',
  'benchod',
  'bhosdi',
  'bhosdike',
  'bhosdika',
  'bhosdiwale',
  'bhosadi',
  'bhosadike',
  'bhosda',
  'bhosada',
  'chutiya',
  'chutiye',
  'chutiyon',
  'chutiyapa',
  'gaandu',
  'lavda',
  'lawda',
  'randi ka',
  'randi ke',
  'randi ki',
  'randikhana',
  'haramzada',
  'haramzadi',
  'haramzade',
  'haramkhor',
  'jhaatu',
  'bsdk',
  'bhangi',
  'katua',
  // Hindi, Devanagari
  'मादरचोद',
  'बहनचोद',
  'बेहनचोद',
  'भेनचोद',
  'भोसड़ी',
  'भोसड़ीके',
  'भोसडीके',
  'भोसड़ा',
  'चूतिया',
  'चुतिया',
  'चूतिये',
  'गांडू',
  'गाँडू',
  'रंडी',
  'हरामी',
  'हरामजादा',
  'हरामज़ादा',
  'हरामजादी',
  'हरामखोर',
  'लौड़ा',
  'लवड़ा',
  'भंगी',
  'कटुआ',
  // Kannada, romanised
  'sulemaga',
  'sulemagane',
  'soolemaga',
  'soolemagane',
  'sulimaga',
  'sule maga',
  'sule magane',
  'soole maga',
  'soole magane',
  'bolimaga',
  'bolimagane',
  'boli maga',
  'boli magane',
  'bevarsi',
  'bewarsi',
  'tunne',
  // Kannada script
  'ಸೂಳೆಮಗ',
  'ಸೂಳೆಮಗನೆ',
  'ಸೂಳೆ ಮಗ',
  'ಸೂಳೆ ಮಗನೆ',
  'ಬೋಳಿಮಗ',
  'ಬೋಳಿಮಗನೆ',
  'ಬೋಳಿ ಮಗ',
  'ಬೋಳಿ ಮಗನೆ',
  'ಬೇವರ್ಸಿ',
  'ತುಣ್ಣೆ',
  'ತುಲ್ಲು',
  'ಗಾಂಡು',
];

const SWAPS: Record<string, string> = {
  '@': 'a',
  $: 's',
  '!': 'i',
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
};

/**
 * One spelling for comparing: compatibility forms folded, lower case, no invisible characters and
 * no accents on Latin letters. Marks in other scripts stay: there they are vowels.
 */
const fold = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, '')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFKC');

/** Words with a space either side of each, so a listed word or phrase only matches whole. */
const spaced = (words: readonly string[]) => ` ${words.join(' ')} `;

/** A crop, and the one ordinary phrase that holds a listed word. */
const withoutRapeSeed = (words: string) => words.replace(/ rape(?= seeds? )/g, '');

/** Combining marks are part of a word: Devanagari and Kannada vowel signs are marks. */
const plainWords = (text: string) => text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** As plainWords, with the symbols that can stand for a letter kept in the word. */
const symbolWords = (text: string) =>
  // A "!" not followed by anything is punctuation, not an "i".
  text.replace(/!+(?![\p{L}\p{N}@$])/gu, ' ').match(/[\p{L}\p{M}\p{N}@$!]+/gu) ?? [];

/** The word with look-alike characters read as letters. */
function swapped(word: string): string {
  // Two real letters at least, and more letters than digits, or a size or grade code ("T175",
  // "T1T5") would read as a word.
  const letters = word.match(/\p{L}/gu)?.length ?? 0;
  const digits = word.match(/[013457]/g)?.length ?? 0;
  if (letters < 2 || letters <= digits) return word;
  return word.replace(/[@$!013457]/g, (found) => SWAPS[found] ?? found);
}

/** "word1" is "word"; a number on its own stays. */
const withoutEndDigits = (word: string) => word.replace(/(?<=[\p{L}\p{M}])\p{N}+$/u, '');

const PATTERNS = BLOCKED.map((term) => spaced(plainWords(fold(term))));

function isObjectionable(text: string): boolean {
  const folded = fold(text);
  const plain = plainWords(folded);
  const withSymbols = symbolWords(folded);
  return [
    plain,
    plain.map(withoutEndDigits),
    withSymbols.map(swapped),
    withSymbols.map(withoutEndDigits).map(swapped),
  ]
    .map((words) => withoutRapeSeed(spaced(words)))
    .some((words) => PATTERNS.some((pattern) => words.includes(pattern)));
}

/**
 * Refuses text people will read if it holds a blocked word. The error names the field, by its
 * key in words ("businessName" is "business name"), and never repeats what was typed.
 */
export function assertCleanText(fields: Record<string, string | null | undefined>): void {
  for (const [field, value] of Object.entries(fields)) {
    if (value && isObjectionable(value)) {
      const label = field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
      throw new BadRequestError(
        'TEXT_NOT_ALLOWED',
        `Some words in the ${label} are not allowed. Please change them and try again.`,
      );
    }
  }
}
