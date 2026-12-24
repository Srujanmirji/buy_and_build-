import { savedSearchParts, type SavedSearchParts } from './savedSearch.ts';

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
}

export function searchCardWords(search: { label: string; url: string }): SearchCardWords {
  const { heading, kind, place, budget, details, propertyType } = savedSearchParts(search);
  const line = details.map((word, at) => (at > 0 && word === 'Owners only' ? 'owners only' : word)).join(', ');
  return {
    heading,
    kind,
    propertyType,
    budget,
    details: line,
    stacked: kind && place ? `${kind}\nin ${place}` : heading,
    spoken: [heading, line, budget].filter(Boolean).join(', '),
  };
}
