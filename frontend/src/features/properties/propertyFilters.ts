import type { ListingFilters } from './listings.search';

/**
 * The property filters as the URL holds them, and what they mean to the API.
 *
 * Kept apart from the page so the translation can be tested on its own: the
 * URL speaks a shopper's language ("4+ BHK", "available within 15 days"), the
 * API speaks counts and dates.
 */
export interface PropertyFilterState {
  /** "2,3" — 4 stands for four or more. */
  bhk: string;
  furnishing: string;
  possession: string;
  ownerOnly: boolean;
  verifiedOnly: boolean;
  /** '' | 'now' | '15' | '30' — days from today. */
  available: string;
}

export const BHK_OPTIONS = [
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4', label: '4+ BHK' },
] as const;

export const FURNISHING_OPTIONS = [
  { value: '', label: 'Any furnishing' },
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'semi_furnished', label: 'Semi-furnished' },
  { value: 'fully_furnished', label: 'Fully furnished' },
] as const;

export const POSSESSION_OPTIONS = [
  { value: 'ready', label: 'Ready to move' },
  { value: 'under_construction', label: 'Under construction' },
] as const;

export const AVAILABILITY_OPTIONS = [
  { value: 'now', label: 'Available now' },
  { value: '15', label: 'Within 15 days' },
  { value: '30', label: 'Within 30 days' },
] as const;

/** Adds or removes one BHK choice, keeping the list sorted and free of repeats. */
export function toggleBhk(current: string, value: string): string {
  const chosen = new Set(current.split(',').filter(Boolean));
  if (chosen.has(value)) chosen.delete(value);
  else chosen.add(value);
  return [...chosen].sort().join(',');
}

/** The calendar date, in the viewer's own time zone, `days` from `today`. */
function dateAfter(today: Date, days: number): string {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/**
 * The API filters for this state.
 *
 * Bedrooms and furnishing mean nothing for a plot or a shop, and possession
 * means nothing for a rental, so each only applies where it makes sense — a
 * stale `bhk` in a shared link must not empty the plots tab.
 */
export function apiFilters(
  state: PropertyFilterState,
  tab: 'buy' | 'rent' | 'commercial' | 'plots',
  today: Date,
): Partial<ListingFilters> {
  const isHome = tab === 'buy' || tab === 'rent';
  const days = state.available === 'now' ? 0 : Number(state.available);

  return {
    bedrooms: isHome && state.bhk ? state.bhk : undefined,
    furnishing: isHome && state.furnishing ? state.furnishing : undefined,
    possession: tab !== 'rent' && state.possession ? state.possession : undefined,
    listedBy: state.ownerOnly ? 'owner' : undefined,
    verified: state.verifiedOnly ? 'true' : undefined,
    availableBy:
      tab === 'rent' && state.available && Number.isFinite(days) ? dateAfter(today, days) : undefined,
  };
}

/** How many filters beyond tab, place, text and budget are on. Each BHK counts. */
export function activeFilterCount(state: PropertyFilterState): number {
  return (
    state.bhk.split(',').filter(Boolean).length +
    [state.furnishing, state.possession, state.available].filter(Boolean).length +
    Number(state.ownerOnly) +
    Number(state.verifiedOnly)
  );
}
