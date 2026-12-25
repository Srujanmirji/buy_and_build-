import { canonicalServiceType } from './service-taxonomy.ts';
import { providerFilters } from './trade-catalogue.ts';

/**
 * How the trade catalogue reads, and the trades a business can be listed under.
 * The website and the app both use these, so a trade has one name and one slug.
 */

/** Spelling fixes for the client sheet. On-screen text only. */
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
  [/\s{2,}/g, ' '],
];

/** Words that stay in capitals when the rest is title-cased. */
const ACRONYMS = new Set(['AC', 'TV', 'CCTV', 'POP', '2D', '3D', 'B2B', 'HVAC']);
const SMALL_WORDS = new Set(['and', 'or', 'with', 'for', 'of', 'in', 'the', 'a']);

/** "WIRING & ELECRTICIAN" → "Wiring & Electrician". "B2B" → "For offices and shops". */
export function displayLabel(raw: string): string {
  let text = raw.trim();
  for (const [pattern, replacement] of FIXES) text = text.replace(pattern, replacement);
  if (text === 'B2B') return 'For offices and shops';
  if (text === 'CCTV B2B') return 'CCTV for offices and shops';
  return text
    .split(' ')
    .map((word, index) => {
      if (ACRONYMS.has(word)) return word;
      const lower = word.toLowerCase();
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.replace(
        /(^|[-/(])([a-z])/g,
        (_, before: string, letter: string) => before + letter.toUpperCase(),
      );
    })
    .join(' ');
}

/** "Security, CCTV Sales and Services" → "security-cctv-sales-and-services". */
export function urlSlug(label: string): string {
  return displayLabel(label)
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** "WIRING & ELECRTICIAN" → "Wiring & Elecrtician"; acronyms stay upper case. */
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

export function tradeLabel(term: string) {
  return nicheForTerm(term)?.choices.find((choice) => choice.term === term)?.label;
}

/** Every trade term a professional can register under, once each. */
export const tradeTerms = [
  ...new Set(tradeNiches.flatMap((niche) => niche.choices.map((choice) => choice.term))),
];
