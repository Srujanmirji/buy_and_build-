/**
 * The company’s support line, shown by the website and the app. Given on
 * 28 December 2026. Must be a number someone answers; set it to null and every
 * place that shows a phone line hides it.
 */
export const SUPPORT_PHONE: string | null = '+91 89048 13030';

/**
 * Whether free text carries a way to reach someone directly.
 *
 * A professional's number is revealed through BuyNBuild's contact access —
 * free for subscribers, a counted reveal for everyone else. A number typed
 * into a business name or an "about" line would skip that, so the onboarding
 * form refuses it as the user types and the API refuses it again on save.
 *
 * It looks for the shapes people actually use: a phone number of 7 digits or
 * more however it is spaced, punctuated or spelled (+91 98450 12345,
 * 98450/12345, ９８４５０１２３４５, ९८४५०१२३४५, 9845O12345, "nine eight four
 * five..."), an email address (also "name at gmail dot com"), a link
 * (also t.me/ and wa.me/), "WhatsApp me"-style invitations and a social handle
 * next to a word like "insta" or "DM". Ordinary names that contain a short
 * number — "Sai 24x7 Electricals", "Shop No 12" — pass, and so do prices
 * written with commas (₹85,00,000), dates, year ranges, RERA numbers, the
 * ISO and IS standards builders name (ISO/IEC 17025:2017, IS 456:2000) and
 * BuyNBuild's own codes, unless digits run on from them into a phone number.
 *
 * Every pattern has bounded repeats or a single way to match, so the check is
 * linear in the length of the text.
 */
export function hasContactDetails(text: string): boolean {
  return contactSpans(text).length > 0;
}

/**
 * The text with every contact detail `hasContactDetails` looks for replaced by
 * a placeholder, for free text that is shown to someone else: a package, a
 * quote, a message. Platform codes, prices and dates are kept. Long digit runs
 * that are not numbers (a budget written without commas) are removed too;
 * that is the price of catching every way a phone number is written.
 */
export function scrubContactDetails(text: string): string {
  let scrubbed = '';
  let at = 0;
  for (const [start, end] of contactSpans(text)) {
    scrubbed += text.slice(at, start) + REMOVED;
    at = end;
  }
  return scrubbed + text.slice(at);
}

export const REMOVED = '[contact details removed]';

/**
 * Every listing text a poster types that a buyer can read, with the words the
 * refusal uses for it. The API checks each one on submit, draft, edit and
 * publish, and the post form checks the same list, so a field added here is
 * checked everywhere; the API's test holds the public listing contract to it.
 */
export const LISTING_TEXT_FIELDS = {
  title: 'title',
  description: 'description',
  localityPublic: 'locality',
  city: 'city',
  state: 'state',
  subLocality: 'sub-locality',
  landmark: 'landmark',
  projectName: 'project name',
  towerName: 'tower name',
  directions: 'directions',
  pgName: 'PG name',
  reraNumber: 'RERA number',
  idealFor: '"ideal for" list',
  currentBusiness: 'current business list',
} as const;

export type ListingTextField = keyof typeof LISTING_TEXT_FIELDS;

/**
 * Why a listing's text is refused, or null when it is fine. Buyers reach a
 * poster through Buy N Build, so a phone number, email or link is refused; a
 * platform code like PROP-2026-000001 passes. The post form and the API both
 * ask this, so they agree and the wording lives once.
 */
export function listingTextProblem(field: ListingTextField, text: string): string | null {
  // A registration number is a long run of digits by nature, so its digits are
  // judged together, across its letters; it is still refused for an address, a
  // link or an invitation.
  const found =
    field === 'reraNumber' && isRegistrationCode(text)
      ? hidesPhone(text) || contactSpans(text, NOT_DIGITS).length > 0
      : contactSpans(text).length > 0;
  return found ? listingContactMessage(field) : null;
}

/** What is said when a listing field is refused for contact details. */
export function listingContactMessage(field: ListingTextField): string {
  return `Remove phone numbers, emails and links from the ${LISTING_TEXT_FIELDS[field]}; buyers reach you through Buy N Build.`;
}

/**
 * listingTextProblem for a field as a listing holds it: text, a list of tags
 * (each, and all together, since a number split across two tags is still a
 * number), or nothing.
 */
export function listingFieldProblem(
  field: ListingTextField,
  value: string | readonly string[] | null | undefined,
): string | null {
  const texts = value == null ? [] : typeof value === 'string' ? [value] : [...value, value.join(', ')];
  for (const text of texts) {
    const problem = listingTextProblem(field, text);
    if (problem !== null) return problem;
  }
  return null;
}

/** The API's code when it refuses a field: TITLE_HAS_CONTACT_DETAILS, LOCALITY_PUBLIC_HAS_CONTACT_DETAILS... */
export function contactDetailsCode(field: ListingTextField): string {
  return `${field.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}_HAS_CONTACT_DETAILS`;
}

/**
 * Why a buyer requirement's city or localities are refused, or null. Every
 * agent browsing requirements reads them; the form and the API both ask this.
 */
export function requirementTextProblem(field: 'city' | 'localities', text: string): string | null {
  return hasContactDetails(text)
    ? `Remove phone numbers, emails and links from the ${field}; sellers reach you through Buy N Build.`
    : null;
}

/** What the form and the API say when they refuse it. */
export const CONTACT_DETAILS_MESSAGE =
  'Leave out phone numbers, emails and links — customers reach you through Buy N Build.';

// --- How it is found -------------------------------------------------------

// What people put between the digits of a number: anything but a letter or a
// digit (U+0001 marks a kept number). normalise cuts every run of them to four,
// so "98450 - - - - 12345" is one number and a page of punctuation costs nothing.
const SEP = String.raw`[^\p{L}\p{N}\u0001]`;
const NUMBER_WORD = '(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)';
// A digit, or a number spelled out as its own word.
const TOKEN = String.raw`(?:\d|(?<![a-z])${NUMBER_WORD}(?![a-z]))`;
const DIGITS = new RegExp(String.raw`(?:\+\s{0,2})?${TOKEN}(?:${SEP}{0,4}${TOKEN}){6,}`, 'giu');
const TLD = '(?:com|in|net|org|co|io|me|info|biz)';
// Emails and domains are found from their "@" or ".com", not from every
// letter that might start one; the name before is added in contactSpans.
// "rahul@gmail.com", "rahul @ gmail . com", "rahul @ gmail". Spaced out, only
// the mail hosts nobody names otherwise ("Flat @ Live Oak" is an address).
const EMAIL = new RegExp(
  String.raw`(?<=[^\s@]\s{0,2})@(?:[^\s@]{1,253}\.[a-z]{2,}|\s{0,2}[a-z0-9-]{1,63}\s{1,2}\.\s{1,2}${TLD}\b|(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|rediffmail|rediff|icloud|protonmail|proton|aol|zoho)\b|\s{1,2}(?:gmail|googlemail|yahoo|ymail|hotmail|rediffmail|icloud|protonmail)\b)`,
  'giu',
);
// "rahul at gmail dot com", "rahul (at) gmail [dot] com", "at the rate". The dot
// is spelled, written tight or spaced on both sides, so "flat at Koramangala.
// In the heart of..." is a sentence.
const SPELLED_EMAIL = new RegExp(
  String.raw`(?<=[a-z0-9._%+-]\s{0,3})(?:[([{<]\s{0,2}at\s{0,2}[)\]}>]|\sat\s{1,2}the\s{1,2}rate\s|\sat\s|\s{0,2}@\s{0,2})\s{0,3}[a-z0-9-]{1,63}(?:\s{0,3}(?:[([{<]\s{0,2}dot\s{0,2}[)\]}>]|\sdot\s)\s{0,3}|\.|\s{1,3}\.\s{1,3})${TLD}\b`,
  'giu',
);
// A domain label of two or more characters, so B.Com and M.Com are degrees;
// also "rahulhomes dot in".
const DOMAIN = new RegExp(
  String.raw`(?<=[a-z0-9][a-z0-9-])(?:\.(?:com|in|net|org|co|io|biz|info|me|link)\b|\s{0,2}[([{<]\s{0,2}dot\s{0,2}[)\]}>]\s{0,2}${TLD}\b|\sdot\s{1,2}${TLD}\b)`,
  'giu',
);
// Links, messaging links, and the shorteners and link-in-bio pages that hide one.
const LINK = /\bhttps?:\/\/|\bwww\.|\b(?:wa|t|ig|m)\.me\b|\b(?:bit\.ly|tinyurl\.com|linktr\.ee|wa\.link|cutt\.ly|rb\.gy|goo\.gl)\b/giu;
// "Ph:" or "Phone no." but not the "Ph." of Ph.D.
const INVITE =
  /\bwh?ats?\s{0,2}app?\b|\btele\s{0,2}gram\b|\bcall\s{1,3}(?:me|us)\b|\bph(?:one)?\s{0,3}(?:no|number)?\s{0,3}[:.-](?![a-z])/giu;
const SOCIAL = '(?:insta(?:gram)?|ig|telegram|tg|snap(?:chat)?|twitter|facebook|fb|dm|message|msg|ping|follow|contact|reach)';
const HANDLE = new RegExp(
  String.raw`\b${SOCIAL}\b[^@\n]{0,24}@[a-z0-9._]{2,30}|@[a-z0-9._]{2,30}[^@\n]{0,24}\b${SOCIAL}\b|\b(?:insta(?:gram)?|ig|telegram|tg|snap(?:chat)?)\s{0,3}(?:id|handle)?\s{0,3}[:-]\s{0,3}[a-z0-9._]{3,30}`,
  'giu',
);

const NOT_DIGITS = [EMAIL, SPELLED_EMAIL, DOMAIN, LINK, INVITE, HANDLE];
const CONTACT_PATTERNS = [DIGITS, ...NOT_DIGITS];
// The name an address starts with, walked back over from its "@" or ".com".
const STARTS_BACK: ReadonlyMap<RegExp, RegExp> = new Map([
  [EMAIL, /[^\s@]/u],
  [DOMAIN, /[a-z0-9.-]/iu],
]);

// Numbers that are not a way to reach anyone. Each is kept only when no digit
// runs into it from before; digits running on after it are judged with it.
const NO_DIGIT_BEFORE = String.raw`(?<!\d${SEP}{0,4})`;
// BuyNBuild's own references (BNB-2026-482913, PROP-…, SRV-…, PRJ-…,
// BNB-HELP-…): quoting one is how a buyer and seller talk about an order.
// ponytail: an invented code still carries six free digits; the rest of a
// number has to sit away from it, where it is caught.
const PLATFORM_CODE = new RegExp(
  String.raw`${NO_DIGIT_BEFORE}\b(?:BNB(?:-(?:HELP|SELLER|AGENT))?|PROP|SRV|PRJ)-20\d{2}-\d{6}\b(?!${SEP}{0,4}\d)`,
  'giu',
);
const KEPT_NUMBERS = new RegExp(
  [
    // ₹85,00,000 and 1,250,000: Indian and Western grouping, with paise.
    String.raw`\b(?:\d{1,2}(?:,\d\d){1,4},\d{3}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?\b`,
    // 31-03-2027, 31/3/2027 and 2027-03-31.
    String.raw`\b(?:0?[1-9]|[12]\d|3[01])([-\/.])(?:0?[1-9]|1[0-2])\1(?:19|20)\d\d\b`,
    String.raw`\b(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b`,
    // Built 2019-2020.
    String.raw`\b(?:19|20)\d\d\s{0,2}[-\/]\s{0,2}(?:19|20)\d\d\b`,
    // 580029, unless digits run straight on from it (580029, 2 BHK is fine).
    String.raw`\b[1-9]\d{5}\b(?![\s\/_:+*#=|~()\[\]{}'"-]{0,4}\d)(?![.,;]\d)`,
    // 1200-1500 sq ft.
    String.raw`\b\d{3,5}\s{0,2}[-\/]\s{0,2}\d{3,5}\s{0,2}(?:sq\.?\s{0,2}(?:ft|feet|yd|yards|m)|sqft|sft|square|acres?|guntas?|cents?|yards?|yds|ft|feet|sqm|m2)\b`,
    // MahaRERA's P52100012345 (A for an agent) and Telangana's P02400001234 on
    // their own: the fixed zeros leave no room for a phone number, and digits
    // or two spelled ones just after refuse it.
    String.raw`\b(?:p0[1-5]|[pa]5[0-3])\d000\d{5}\b(?!${SEP}{0,4}(?:\d|${TOKEN}${SEP}{1,4}${TOKEN}))`,
    // PRM/KA/RERA/1251/309/PR/171015/000123, and MahaRERA P52100012345 named as one.
    String.raw`\b(?:[a-z]{1,10}\/){1,4}rera(?:\/[a-z0-9]{1,20}){1,8}`,
    String.raw`(?<=rera[\s:.#-]{0,6}(?:reg(?:istration)?\.?[\s:.#-]{0,6})?(?:no\.?|number)?[\s:.#-]{0,6})[a-z]{1,12}\d{10,14}\b`,
  ]
    .map((shape) => `${NO_DIGIT_BEFORE}(?:${shape})`)
    .join('|'),
  'giu',
);
// ISO 9001:2015, ISO/IEC 17025:2017, IS 456:2000 and IS:1786-2008, for the
// certificates and materials builders name. Only these numbers, so neither name
// can front a phone number, and IS only in capitals: "is" is also a word.
const STANDARD = String.raw`\b(?:[Ii][Ss][Oo](?:\s?\/\s?[Ii][Ee][Cc])?[\s:-]{0,2}(?:9001|14001|17025|22000|27001|45001|50001)|IS[\s:-]{0,2}(?:269|383|455|456|800|875|1077|1239|1489|1786|1893|2062|2185|4985|8112|10262|10500|12269|13920|14687|15622|15658))\s{0,2}[:-]\s{0,2}(?:19|20)\d\d\b`;
// One may follow another in a list; any other digit just before refuses it.
const STANDARDS = new RegExp(String.raw`(?:${NO_DIGIT_BEFORE}|(?<=${STANDARD}${SEP}{1,4}))${STANDARD}`, 'gu');
// Digits that run on after a kept number, judged together with it.
const RUN_ON = new RegExp(String.raw`(?:${SEP}{0,4}\d{1,12}){1,6}`, 'uy');

/** Digits that start with a mobile number, whatever follows it. */
function startsWithMobile(digits: string): boolean {
  return /^(?:91|0)?[6-9]\d{9}/u.test(digits);
}

/** Digits that start with a mobile number, or with a landline and its STD code. */
function startsWithPhone(digits: string): boolean {
  return startsWithMobile(digits) || /^0\d{9}/u.test(digits);
}

/**
 * Whether a run of digits found in the text is a number to refuse. One number
 * (digits with spaces, dots or dashes between) of seven digits or more is. A
 * list of numbers ("Survey No. 123/4, 125/6", "Units 101, 102, 103", "Rent
 * 15000 + 2000") is only when its digits read on into a phone number from the
 * start of one of them, so "98450, 12345" is still refused.
 * shortcut: a list of round thousands ("65,000 / 70,000") is a price list even
 * if its digits make a mobile; a 7- or 8-digit landline split by a comma or
 * slash passes.
 */
function isNumberRun(run: string): boolean {
  const text = run.toLowerCase().replace(NUMBER_WORDS, (word) => String(NUMBER_VALUE[word] ?? ''));
  const groups = text
    .split(/[,\/+;&|]/u)
    .map((group) => group.replace(/\D/gu, ''))
    .filter((group) => group !== '');
  if (groups.length < 2 || groups.some((group) => group.length >= 7)) return true;
  const amounts = text
    .split(/[\/+;&|]|,\s/u)
    .map((amount) => amount.replace(/\D/gu, ''))
    .filter((amount) => amount !== '');
  if (amounts.length > 1 && amounts.every((amount) => amount.endsWith('000'))) return false;
  const digits = groups.join('');
  let at = 0;
  for (const group of groups) {
    if (startsWithPhone(digits.slice(at, at + 12))) return true;
    at += group.length;
  }
  return false;
}

const NUMBER_WORDS = new RegExp(String.raw`(?<![a-z])${NUMBER_WORD}(?![a-z])`, 'gu');
const NUMBER_VALUE: Readonly<Record<string, number>> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
};

// Karnataka's registration number, PRM/KA/RERA/1251/309/PR/171015/000123,
// whose date part (DDMMYY) can make a mobile number out of its digits.
const KARNATAKA_RERA =
  /^PRM\/KA\/RERA\/\d{4}\/\d{3}\/(?:PR|AG)\/(?:0[1-9]|[12]\d|3[01])(?:0[1-9]|1[0-2])\d\d\/\d{6}$/iu;

// Telangana's registration number, P02400001234: its "0" and ten digits read
// as a landline with an STD code, so this exact shape is not one.
const TELANGANA_RERA = /^P0[1-5]\d000\d{5}$/iu;

// What people type before the number in the RERA field.
const RERA_LABEL = /^(?:ts[\s-]?)?rera\s{0,2}(?:reg(?:istration|d)?\.?\s{0,2})?(?:no\.?|number|id)?[\s.-]{1,3}/iu;

/**
 * Whether a code's digits, read together across its letters and separators,
 * hold a mobile number anywhere, or a part of it between letters is a landline
 * with its STD code. "A98450B12345" and "PRM/KA/RERA/98450/X/12345" do, and
 * so does a number spelled out in words.
 * shortcut: a 7- or 8-digit landline with no STD code passes.
 */
function hidesPhone(code: string): boolean {
  const number = code.trim().replace(RERA_LABEL, '');
  if (KARNATAKA_RERA.test(number) || TELANGANA_RERA.test(number)) return false;
  const plain = normalise(code)
    .plain.toLowerCase()
    .replace(NUMBER_WORDS, (word) => String(NUMBER_VALUE[word] ?? ''));
  return (
    /[6-9]\d{9}/u.test(plain.replace(/\D/gu, '')) ||
    plain.split(/\p{L}+/u).some((part) => /^0\d{9,10}$/u.test(part.replace(/\D/gu, '')))
  );
}

/**
 * Shaped like a registration number such as PRM/KA/RERA/1251/309/PR/171015/000123,
 * P52100012345 or TN/29/Building/0123/2020: letters, digits and separators only.
 */
function isRegistrationCode(text: string): boolean {
  const code = text.trim();
  return /^[a-z0-9\/ .-]{4,60}$/iu.test(code) && /[a-z]/iu.test(code);
}

/** The text with each code point in its plain form, and where each came from. */
function normalise(text: string): { plain: string; origin: number[] } {
  let plain = '';
  const origin: number[] = [];
  // How many separators in a row have been kept: at most four.
  let separators = 0;
  for (let index = 0; index < text.length; ) {
    const char = String.fromCodePoint(text.codePointAt(index) ?? 0);
    // Zero-width spaces, joiners and soft hyphens (Cf) split nothing a reader
    // sees. Other marks, dashes, dots and symbols (keycaps, en dashes, middle
    // dots, bullets) become a space.
    const form =
      char < '\u0080'
        ? char.replace('\u0001', ' ')
        : /\p{Cf}/u.test(char)
          ? ''
          : /\p{Nd}/u.test(char)
            ? String(digitValue(char))
            : char.normalize('NFKC').replace(/[^\0-\u007F\p{L}\p{N}]/gu, ' ');
    for (const unit of form) {
      separators = /[\p{L}\p{N}\u0001]/u.test(unit) ? 0 : separators + 1;
      if (separators > 4) continue;
      origin.push(index);
      plain += unit;
    }
    index += char.length;
  }
  origin.push(text.length);
  // O and l typed for 0 and 1 inside a number: 9845O12345, 9845 O 12345.
  plain = plain
    .replace(/(?<=\d)[oOlI|]{1,2}(?=\d)/gu, (letters) => letters.replace(/[oO]/gu, '0').replace(/[lI|]/gu, '1'))
    .replace(/(?<=\d[^\p{L}\p{N}]{1,2})[oO](?=[^\p{L}\p{N}]{1,2}\d)/gu, '0');
  return { plain, origin };
}

const DIGIT_VALUES = new Map<string, number>();

/** Unicode lays every decimal digit out as 0 to 9 in a row, so its value is its place in the row. */
function digitValue(char: string): number {
  const known = DIGIT_VALUES.get(char);
  if (known !== undefined) return known;
  const codePoint = char.codePointAt(0) ?? 0;
  let before = 0;
  while (before < 50 && /\p{Nd}/u.test(String.fromCodePoint(codePoint - before - 1))) before += 1;
  const value = before % 10;
  DIGIT_VALUES.set(char, value);
  return value;
}

/** The text with the kept numbers blanked, so the patterns do not see them. */
function blankKeptNumbers(plain: string): string {
  const blank = (match: string) => '\u0001'.repeat(match.length);
  const blankUnlessPhone = (match: string, ...rest: unknown[]) => {
    const offset = rest.find((value): value is number => typeof value === 'number') ?? 0;
    RUN_ON.lastIndex = offset + match.length;
    const after = RUN_ON.exec(plain)?.[0] ?? '';
    const runsIntoPhone = after !== '' && startsWithMobile((match + after).replace(/\D/gu, ''));
    return hidesPhone(match) || runsIntoPhone ? match : blank(match);
  };
  return plain
    .replace(PLATFORM_CODE, blank)
    .replace(KEPT_NUMBERS, blankUnlessPhone)
    .replace(STANDARDS, blankUnlessPhone);
}

/** Where in the original text each contact detail sits, merged and in order. */
function contactSpans(text: string, patterns: readonly RegExp[] = CONTACT_PATTERNS): Array<[number, number]> {
  const { plain, origin } = normalise(text);
  const searched = blankKeptNumbers(plain);
  const spans: Array<[number, number]> = [];
  for (const pattern of patterns) {
    const back = STARTS_BACK.get(pattern);
    // Walking back stops where the last span of this pattern ended, so a long
    // name is walked once however many addresses follow it.
    let floor = 0;
    for (const match of searched.matchAll(pattern)) {
      if (pattern === DIGITS && !isNumberRun(match[0])) continue;
      let start = match.index;
      while (back && start > floor && back.test(searched[start - 1] ?? '')) start -= 1;
      floor = match.index + match[0].length;
      spans.push([origin[start] ?? text.length, origin[floor] ?? text.length]);
    }
  }
  spans.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of spans) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
