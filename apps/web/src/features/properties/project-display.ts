import type { ProjectCard } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';

const CONSTRUCTION: Record<ProjectCard['constructionStatus'], string> = {
  upcoming: 'New launch',
  under_construction: 'Under construction',
  ready: 'Ready to move',
};

export function constructionLabel(status: ProjectCard['constructionStatus']): string {
  return CONSTRUCTION[status];
}

/** "₹45 L – ₹1.2 Cr", "From ₹45 L", or an honest "Price on request". */
export function priceRange(from: number | null | undefined, to: number | null | undefined): string {
  if (from == null) return 'Price on request';
  if (to == null || to === from) return `From ${formatPropertyPrice(from)}`;
  return `${formatPropertyPrice(from)} – ${formatPropertyPrice(to)}`;
}

/** [0, 2, 3, 4] → "1 RK, 2, 3, 4+ BHK"; empty for a plot-only project. */
export function bhkSummary(bedrooms: readonly number[]): string {
  if (bedrooms.length === 0) return '';
  const rooms = bedrooms.filter((n) => n > 0).map((n) => (n >= 4 ? '4+' : String(n)));
  const words = [...(bedrooms.includes(0) ? ['1 RK'] : []), ...(rooms.length ? [`${[...new Set(rooms)].join(', ')} BHK`] : [])];
  return words.join(', ');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Possession Dec 2027" from a YYYY-MM-DD date, or null when not given. Read without time zones. */
export function possessionLabel(date: string | null | undefined): string | null {
  const match = date ? /^(\d{4})-(\d{2})-\d{2}$/.exec(date) : null;
  if (!match) return null;
  return `Possession ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

/** Comma lists from the URL, kept to the values the page offers. */
export const CONSTRUCTION_FILTERS = [
  { value: 'upcoming', label: 'New launch' },
  { value: 'under_construction', label: 'Under construction' },
  { value: 'ready', label: 'Ready to move' },
] as const;
