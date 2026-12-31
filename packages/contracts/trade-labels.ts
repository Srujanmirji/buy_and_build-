import { canonicalServiceType } from './service-taxonomy.ts';
import { providerFilters } from './trade-catalogue.ts';

/**
 * How the trade catalogue reads, and the trades a business can be listed under.
 * The website and the app both use these, so a trade has one name and one slug.
 */

/** Spelling fixes for the client sheet. On-screen text and addresses only. */
const FIXES: readonly [RegExp, string][] = [
  [/ELECRTICIAN/g, 'ELECTRICIAN'],
  [/DOMESTIIC/g, 'DOMESTIC'],
  [/BEUTY/g, 'BEAUTY'],
  [/TECHNITIAN/g, 'TECHNICIAN'],
  [/\bOWEN\b/g, 'OVEN'],
  [/CARPENTARY/g, 'CARPENTRY'],
  [/PARTIONS/g, 'PARTITIONS'],
  [/PAVOUR/g, 'PAVER'],
  [/EQUIPMENTS/g, 'EQUIPMENT'],
  [/\s+MULTI OPTIONAL$/, ''],
];

/** Wording fixes. Names only: a group's address is already shared, so `urlSlug` leaves these out. */
const WORDING: readonly [RegExp, string][] = [
  [/\bHOUSE KEEPING\b/, 'HOUSEKEEPING'],
  [/^LIGHTINGS$/, 'LIGHTING'],
  [/\bBODY GUARDS\b/, 'BODYGUARDS'],
  [/\bSET BACK\b/, 'SETBACK'],
  [/\bUN PACKING\b/, 'UNPACKING'],
  [/\bUTENSILS WASHING\b/, 'UTENSIL WASHING'],
  [/\bWINDOWS AND VENTILATOR\b/, 'WINDOW AND VENTILATOR'],
  [/\bOTHER APPLIANCES\b/, 'OTHER APPLIANCE'],
  [/\bDUSTING WIPING\b/, 'DUSTING, WIPING'],
  [/ (OCCUPIED|EMPTY) HOME$/, ', $1 HOME'],
  [/^SPACE PLANNING 2D 3D\b/, 'SPACE PLANNING AND 2D / 3D'],
  [/\bROAD ROLLERS WITH OPERATORS\b/, 'ROAD ROLLER WITH OPERATOR'],
  [/ *\/ */g, ' / '],
];

const fix = (text: string, fixes: readonly [RegExp, string][]) =>
  fixes.reduce((fixed, [pattern, replacement]) => fixed.replace(pattern, replacement), text);

const respell = (raw: string) => fix(raw.trim().replace(/\s+/g, ' ').toUpperCase(), FIXES);

/** Words that stay in capitals. */
const ACRONYMS = new Set(['AC', 'TV', 'CCTV', 'POP', '2D', '3D', 'B2B', 'HVAC']);
const ACRONYM = new RegExp(`\\b(?:${[...ACRONYMS].join('|')})\\b`, 'gi');

/** "WIRING & ELECRTICIAN" → "Wiring & electrician". "B2B" → "For offices and shops". */
export function displayLabel(raw: string): string {
  const text = fix(respell(raw), WORDING);
  if (text === 'B2B') return 'For offices and shops';
  if (text === 'CCTV B2B') return 'CCTV for offices and shops';
  const words = text.toLowerCase().replace(ACRONYM, (word) => word.toUpperCase());
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The choice that means the whole group: "Security, CCTV sales and services" → "All security, CCTV sales and services". */
export function allOf(heading: string): string {
  return `All ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`;
}

/** "Security, CCTV Sales and Services" → "security-cctv-sales-and-services". */
export function urlSlug(label: string): string {
  return respell(label)
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * "WIRING & ELECRTICIAN" → "Wiring & Elecrtician"; acronyms stay upper case.
 * The sheet's own spelling, as expert roles are saved. `displayLabel` is for the screen.
 */
export function titleCase(label: string) {
  return label
    .trim()
    .split(/\s+/)
    .map((word) =>
      ACRONYMS.has(word.toUpperCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ');
}

export interface TradeChoice {
  /** The category the listing is saved under: the filter's own term. */
  term: string;
  label: string;
}

export interface TradeNiche {
  id: string;
  heading: string;
  section: string;
  choices: TradeChoice[];
}

const B2B = /^(CCTV )?B2B$/i;

/** Sheet1's provider niches, each with the trades a professional can register under. */
export const tradeNiches: TradeNiche[] = providerFilters.flatMap((section) =>
  section.niches.map((niche) => {
    const seen = new Set<string>();
    const choices: TradeChoice[] = [];
    for (const option of niche.options) {
      if (option.all) continue;
      const term = canonicalServiceType(option.terms[0]!);
      if (seen.has(term)) continue;
      seen.add(term);
      choices.push({
        term,
        label: B2B.test(option.label)
          ? `${titleCase(niche.heading)} for businesses`
          : titleCase(option.label),
      });
    }
    return {
      id: niche.id,
      heading: titleCase(niche.heading),
      section: titleCase(section.heading ?? 'More services'),
      choices,
    };
  }),
);

/** The niche a saved category belongs to — the first one listing it. */
export function nicheForTerm(term: string) {
  return tradeNiches.find((niche) => niche.choices.some((choice) => choice.term === term));
}

/**
 * The words an interest in this trade is saved under, and counted by for the
 * business: the sheet's own spelling. `tradeName` is for the screen.
 */
export function tradeLabel(term: string) {
  return nicheForTerm(term)?.choices.find((choice) => choice.term === term)?.label;
}

/** A category as people read it: "owen_repair_technician" → "Oven repair technician". */
export function tradeName(category: string): string {
  return displayLabel(
    tradeLabel(canonicalServiceType(category)) ?? category.replace(/[_-]+/g, ' '),
  );
}

/** Every trade term a professional can register under, once each. */
export const tradeTerms = [
  ...new Set(tradeNiches.flatMap((niche) => niche.choices.map((choice) => choice.term))),
];

/** The catalogue's names as they were saved: the sheet's label, or the category's id in words. */
const SAVED_NAMES = new Set(
  tradeTerms.flatMap((term) =>
    [tradeLabel(term) ?? '', term.replaceAll('_', ' ')].map((name) => name.toLowerCase()),
  ),
);

/**
 * Saved text that is a catalogue name, or one followed by its place ("Owen
 * Repair Technician in Vidyagiri"), as people read it. A person's own words
 * come back as they were typed.
 */
export function savedName(text: string): string {
  const [name = ''] = text.split(' in ', 1);
  return SAVED_NAMES.has(name.toLowerCase()) ? displayLabel(name) + text.slice(name.length) : text;
}
