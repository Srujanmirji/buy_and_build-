import { PROPERTY_TYPES } from './listingDisplay.ts';
import { savedSearchParts, type SavedSearchParts } from './savedSearch.ts';
import { COMMERCIAL_TYPES, PLOT_TYPES } from './searchFilters.ts';

/** How page 2 arranges the Saved cards: one large, then two up, then whatever is left alone. */
export type CardRow<T> = { shape: 'lead' | 'tail'; items: [T] } | { shape: 'pair'; items: [T, T] };

/** Under this width, or past this text size, a narrow column breaks "Remove" and city names inside the word. */
export const isCramped = (width: number, fontScale: number) => width < 340 || fontScale > 1.2;

/**
 * `hasLead` is false when the first item cannot be drawn large (a home that has left the market).
 * `isSingle` puts every item on its own row.
 */
export function cardRows<T>(items: readonly T[], hasLead: boolean, isSingle = false): CardRow<T>[] {
  if (isSingle) return items.map((item) => ({ shape: 'tail', items: [item] }));
  const rows: CardRow<T>[] = [];
  const [first] = items;
  const isLed = hasLead && first !== undefined;
  if (isLed) rows.push({ shape: 'lead', items: [first] });
  for (let at = isLed ? 1 : 0; at < items.length; at += 2) {
    const [left, right] = items.slice(at, at + 2);
    if (left === undefined) break;
    rows.push(right === undefined ? { shape: 'tail', items: [left] } : { shape: 'pair', items: [left, right] });
  }
  return rows;
}

export interface SearchCardWords extends Pick<SavedSearchParts, 'heading' | 'kind' | 'propertyType'> {
  /** The heading on the two lines a narrow card draws. */
  stacked: string;
  /** "3 BHK, owners only". Empty when the search says no more. */
  details: string;
  budget: string | null;
  /** For a screen reader, on the buttons that would otherwise read alike. */
  spoken: string;
  /** The card's button: "See homes" only where the types or bedrooms searched rule out land and shops. */
  openLabel: 'See homes' | 'See listings';
}

const NOT_HOMES = new Set([...PLOT_TYPES, ...COMMERCIAL_TYPES]);
const NOT_HOME_WORDS = new Set(PROPERTY_TYPES.filter((type) => NOT_HOMES.has(type.id)).map((type) => type.label));

/** "1 RK", "3 BHK", "4+ BHK": only a home has these. */
const BEDROOM_WORD = /^(1 RK|\d\+? BHK)$/;

/**
 * Land or shops, by the type searched or the words. "3 property types" does not say which, so it may
 * be either, and so may a search that names neither a type nor bedrooms.
 */
function findsMoreThanHomes({ kind, propertyType, details }: SavedSearchParts): boolean {
  if (kind === null || (propertyType !== null && NOT_HOMES.has(propertyType))) return true;
  const words = details.flatMap((word) => word.split(', '));
  if (words.some((word) => NOT_HOME_WORDS.has(word) || word.endsWith(' property types'))) return true;
  return propertyType === null && !words.some((word) => BEDROOM_WORD.test(word));
}

export function searchCardWords(search: { label: string; url: string }): SearchCardWords {
  const parts = savedSearchParts(search);
  const { heading, kind, place, budget, details, propertyType } = parts;
  const line = details.map((word, at) => (at > 0 && word === 'Owners only' ? 'owners only' : word)).join(', ');
  return {
    heading,
    kind,
    propertyType,
    budget,
    details: line,
    stacked: kind && place ? `${kind}\nin ${place}` : heading,
    spoken: [heading, line, budget].filter(Boolean).join(', '),
    openLabel: findsMoreThanHomes(parts) ? 'See listings' : 'See homes',
  };
}
