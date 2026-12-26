import { savedSearchParts, type SavedSearchParts } from './savedSearch.ts';

/** Under this width, or past this text size, a narrow column breaks "Remove" and city names inside the word. */
export const isCramped = (width: number, fontScale: number) => width < 340 || fontScale > 1.2;

export interface SearchCardWords extends Pick<
  SavedSearchParts,
  'heading' | 'kind' | 'propertyType'
> {
  /** "3 BHK, owners only". Empty when the search says no more. */
  details: string;
  budget: string | null;
  /** For a screen reader, on the buttons that would otherwise read alike. */
  spoken: string;
}

export function searchCardWords(search: { label: string; url: string }): SearchCardWords {
  const { heading, kind, budget, details, propertyType } = savedSearchParts(search);
  const line = details
    .map((word, at) => (at > 0 && word === 'Owners only' ? 'owners only' : word))
    .join(', ');
  return {
    heading,
    kind,
    propertyType,
    budget,
    details: line,
    spoken: [heading, line, budget].filter(Boolean).join(', '),
  };
}
