import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, listedAreaSqft } from '@buybuild/utils/formatters';
import { postedAgo } from '../../lib/dates.ts';
import { cardPrice, cardTitle, homeName, type CardDetail } from './listingCard.ts';

const POSTER = { owner: 'Owner', agent: 'Agent', builder: 'Builder' } as const;
const POSSESSION = { ready: 'ready to move', under_construction: 'under construction' } as const;

export interface FullCardWords {
  price: string;
  title: string;
  /** Short facts, one per line, at the right of a large card. */
  meta?: string;
  /** The grey lines under the title. */
  place?: string;
}

const joined = (separator: string, ...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(separator);

/**
 * A listing card's words as page 2 places them. Search (`posted`) says who
 * listed it and when; Saved (`possession`) says whether it is ready.
 */
export function fullCardWords(listing: PublicListing, detail: CardDetail, size: 'large' | 'small', now: Date): FullCardWords {
  const { amount, unit } = cardPrice(listing);
  const price = unit ? `${amount} ${unit}` : amount;
  const sqft = listedAreaSqft(listing);
  const area = sqft ? formatArea(sqft).replace('sq.ft', 'sq ft') : null;
  const locality = listing.localityPublic.trim() || listing.city.trim();
  const state = listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null;
  const poster = joined(', ', listing.listedBy ? POSTER[listing.listedBy] : null, postedAgo(listing.publishedAt, now));
  const last = detail === 'posted' ? poster : state;

  if (size === 'small') {
    return { price, title: homeName(listing), place: joined('\n', locality, joined(', ', area, last)) };
  }
  if (detail === 'possession') {
    return { price, title: homeName(listing), place: joined(', ', locality, area, state) };
  }
  return { price, title: cardTitle(listing), meta: joined('\n', area, poster) };
}
