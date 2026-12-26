import type {
  LeadStatus,
  Listing,
  ReceivedContactReveal,
  ReceivedRevealCounts,
} from '@buybuild/contracts/types';
import { formatShortDate } from '../../lib/dates.ts';
import { listingPrice } from './listingDisplay.ts';

/**
 * The owner's side of Properties (screens 9–11): which of their listings a
 * filter shows, what the ⋯ menu may offer, how many people asked, and how
 * complete each one is. Pure, so the rules are tested without a phone.
 */

export type ListingFilter = 'all' | 'live' | 'paused' | 'rented';

export const LISTING_FILTERS: readonly { id: ListingFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'paused', label: 'Paused' },
  { id: 'rented', label: 'Rented' },
];

/** "Rented" on the board covers sold too: the API has one state for both. */
const FILTER_STATUS: Record<Exclude<ListingFilter, 'all'>, string> = {
  live: 'published',
  paused: 'paused',
  rented: 'unavailable',
};

/** A filter from the URL; anything unknown is All rather than an empty list. */
export function asListingFilter(value: string | undefined): ListingFilter {
  return LISTING_FILTERS.some((filter) => filter.id === value) ? (value as ListingFilter) : 'all';
}

export function filterListings(listings: readonly Listing[], filter: ListingFilter): Listing[] {
  return filter === 'all'
    ? [...listings]
    : listings.filter((listing) => listing.status === FILTER_STATUS[filter]);
}

export type ListingAction =
  'renew' | 'keep_live' | 'pause' | 'resume' | 'mark_unavailable' | 'put_back' | 'delete';

/** A live listing gets Keep it live once it is this close to leaving search (the website's week). */
const NOTICE_MS = 7 * 24 * 60 * 60 * 1000;

type Expiry = Pick<Listing, 'status' | 'expiresAt'>;

/**
 * Live and leaving search within the week, or already past its date and
 * waiting for the nightly job to take it down. Either way renewing keeps it.
 */
function isDueToLeave(listing: Expiry, now: Date): boolean {
  if (listing.status !== 'published' || !listing.expiresAt) return false;
  return new Date(listing.expiresAt).getTime() - now.getTime() <= NOTICE_MS;
}

/**
 * Only what the API will accept from this state (screen 10): pause and
 * "mark rented" from live, resume from paused, "put back" from rented or
 * sold, renew from expired, and Keep it live first in a live listing's last
 * week. Anything else (under review, taken down by our team) can only be
 * deleted. Delete is always last, because it is the one that can't be undone.
 */
export function listingActions(listing: Expiry, now = new Date()): ListingAction[] {
  switch (listing.status) {
    case 'published':
      return isDueToLeave(listing, now)
        ? ['keep_live', 'pause', 'mark_unavailable', 'delete']
        : ['pause', 'mark_unavailable', 'delete'];
    case 'paused':
      return ['resume', 'delete'];
    case 'unavailable':
      return ['put_back', 'delete'];
    case 'expired':
      return ['renew', 'delete'];
    default:
      return ['delete'];
  }
}

/** One line under an expired or soon-to-leave listing, so the ⋯ action isn't the only clue. */
export function expiryNote(listing: Expiry, now = new Date()): string | null {
  if (listing.status === 'expired') return 'Out of search. Renew to bring it back.';
  if (!isDueToLeave(listing, now)) return null;
  const leavesAt = new Date(listing.expiresAt ?? '');
  return leavesAt.getTime() > now.getTime()
    ? `Leaves search on ${formatShortDate(listing.expiresAt)}`
    : 'Leaving search now unless you keep it live.';
}

export function actionLabel(action: ListingAction, purpose: Listing['purpose']): string {
  switch (action) {
    case 'renew':
      return 'Renew';
    case 'keep_live':
      return 'Keep it live';
    case 'pause':
      return 'Pause';
    case 'resume':
      return 'Resume';
    case 'mark_unavailable':
      return purpose === 'rent' ? 'Mark rented' : 'Mark sold';
    case 'put_back':
      return 'Put back on the market';
    case 'delete':
      return 'Delete';
  }
}

/** Live, rented and expired have their own words for an owner; the rest use the shared labels. */
export function ownerStatus(
  listing: Pick<Listing, 'status' | 'purpose'>,
): { label: string; tone: 'success' | 'neutral' | 'warning' } | null {
  switch (listing.status) {
    case 'published':
      return { label: 'Live', tone: 'success' };
    case 'paused':
      return { label: 'Paused', tone: 'neutral' };
    case 'unavailable':
      return { label: listing.purpose === 'rent' ? 'Rented' : 'Sold', tone: 'neutral' };
    case 'expired':
      return { label: 'Expired', tone: 'warning' };
    case 'draft':
      return { label: 'Draft', tone: 'neutral' };
    default:
      return null;
  }
}

/**
 * What our team wrote about a listing, and what to call it. A taken-down
 * listing always says why, even when no reason was recorded, because the
 * poster has no other way to learn it.
 */
export function reviewNote(
  listing: Pick<Listing, 'status' | 'reviewerFeedback'>,
): { title: string; text: string } | null {
  const feedback = listing.reviewerFeedback?.trim() ?? '';
  if (listing.status === 'rejected') {
    return {
      title: 'Why it was taken down',
      text: feedback || 'Our team took this listing down and did not record a reason.',
    };
  }
  return feedback ? { title: 'Reviewer’s note', text: feedback } : null;
}

/**
 * How many people asked about each listing, from one request for all of
 * them (no request per row). A listing nobody asked about has no row, so
 * it reads 0; null while the counts haven't arrived, so nothing is claimed.
 */
export function askedByCode(
  counts: ReceivedRevealCounts | undefined,
): (listingCode: string) => number | null {
  if (!counts) return () => null;
  const byCode = new Map(
    counts.items
      .filter((row) => row.subjectType === 'listing')
      .map((row) => [row.subjectCode, row.count]),
  );
  return (listingCode) => byCode.get(listingCode) ?? 0;
}

export function askedLabel(count: number): string {
  if (count === 0) return 'No one has asked yet';
  return count === 1 ? '1 person asked' : `${count} people asked`;
}

/** The received list is at least the latest this many; a month with more shows "500+". */
export const RECEIVED_LIMIT = 500;

/**
 * People who asked for the owner's number since the 1st of this month, from
 * the received list. One buyer can be several rows (a reveal and an enquiry, or
 * two listings) and counts once. That list holds the latest 500 of each kind, so
 * past that the true number may be higher, and the dashboard says "500+".
 */
export function askedThisMonth(
  items: readonly Pick<ReceivedContactReveal, 'revealedAt' | 'buyerPhone'>[],
  now: Date,
): string {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const thisMonth = items.filter((item) => new Date(item.revealedAt).getTime() >= monthStart);
  if (thisMonth.length >= RECEIVED_LIMIT) return `${RECEIVED_LIMIT}+`;
  return String(new Set(thisMonth.map((item) => item.buyerPhone)).size);
}

/** The leads page opened from one listing's count (`listing` in the address); no code is all of them. */
export function leadsForListing<
  T extends Pick<ReceivedContactReveal, 'subjectType' | 'subjectCode'>,
>(items: readonly T[], listingCode: string | undefined): T[] {
  if (!listingCode) return [...items];
  return items.filter((item) => item.subjectType === 'listing' && item.subjectCode === listingCode);
}

export const LEAD_STATUSES: readonly { id: LeadStatus; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'called', label: 'Called' },
  { id: 'visit_planned', label: 'Visit planned' },
  { id: 'closed', label: 'Closed' },
];

export function leadStatusLabel(status: LeadStatus): string {
  return LEAD_STATUSES.find((entry) => entry.id === status)?.label ?? status;
}

/** A status from the URL, or null for All. */
export function asLeadStatus(value: string | undefined): LeadStatus | null {
  return LEAD_STATUSES.find((entry) => entry.id === value)?.id ?? null;
}

/** The API refuses a longer note. */
export const LEAD_NOTE_MAX = 500;

const LAND_TYPES: ReadonlySet<string> = new Set(['plot', 'agricultural']);
const HOME_TYPES: ReadonlySet<string> = new Set([
  'apartment',
  'villa',
  'independent_house',
  'duplex',
  'penthouse',
  'builder_floor',
  'serviced_apartment',
  'farmhouse',
  'other_residential',
]);
const MIN_DESCRIPTION = 60;

/**
 * How complete a live or paused listing is, and the one thing most worth
 * adding next, from the API's `completeness`. Null for a sold, rented or
 * taken-down listing: a nudge there only nags about something finished.
 *
 * ponytail: the website's weights (shared/lib/listing-strength.ts), copied
 * so both clients show the same percent. Move it into packages/utils if a
 * third client needs it.
 */
export function listingStrength(listing: Listing): { percent: number; tip: string | null } | null {
  const filled = listing.completeness;
  if (!filled || (listing.status !== 'published' && listing.status !== 'paused')) return null;

  const isRent = listing.purpose === 'rent';
  const isPlot = LAND_TYPES.has(listing.propertyType);
  const price = isRent ? listing.monthlyRentPaise : listing.salePricePaise;
  const checks: { isDone: boolean; weight: number; tip: string }[] = [
    {
      isDone: filled.photoCount >= 1,
      weight: 20,
      tip: 'Add a photo — buyers scroll past listings without one.',
    },
    {
      isDone: filled.photoCount >= 3,
      weight: 10,
      tip: 'Add at least 3 photos so buyers can see each room.',
    },
    // The type: every posted listing has one, but it counts towards the percent.
    { isDone: true, weight: 5, tip: '' },
    {
      isDone: Boolean(listing.pincode) && listing.localityPublic.trim() !== '',
      weight: 10,
      tip: 'Add the pincode and locality.',
    },
    {
      isDone: (price ?? 0) > 0,
      weight: 10,
      tip: `Add the ${isRent ? 'monthly rent' : 'asking price'}.`,
    },
    { isDone: filled.hasArea, weight: 10, tip: `Add the ${isPlot ? 'plot' : 'built-up'} area.` },
    ...(HOME_TYPES.has(listing.propertyType)
      ? [{ isDone: filled.hasBedrooms, weight: 5, tip: 'Say how many bedrooms it has.' }]
      : []),
    ...(isPlot
      ? []
      : [{ isDone: Boolean(listing.furnishing), weight: 5, tip: 'Say whether it is furnished.' }]),
    ...(isRent
      ? [
          { isDone: filled.hasDeposit, weight: 5, tip: 'Add the security deposit.' },
          { isDone: filled.hasAvailableFrom, weight: 5, tip: 'Say when it is free to move in.' },
        ]
      : [{ isDone: filled.hasPossession, weight: 5, tip: 'Say whether it is ready to move in.' }]),
    {
      isDone: filled.descriptionLength >= MIN_DESCRIPTION,
      weight: 15,
      tip: 'Describe it in a few lines: light, neighbours, what is nearby.',
    },
  ];

  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const done = checks.filter((check) => check.isDone).reduce((sum, check) => sum + check.weight, 0);
  return {
    percent: Math.round((done / total) * 100),
    tip: checks.find((check) => !check.isDone)?.tip ?? null,
  };
}

/** What an empty filter says: while more pages exist, "none" is only true of the rows loaded so far. */
export function emptyFilterCopy(
  filterName: string,
  hasMore: boolean,
): { title: string; message: string } {
  if (hasMore)
    return {
      title: `No ${filterName} listings in the ones shown so far`,
      message: 'Tap Show more below to look through the rest.',
    };
  if (filterName === 'rented') {
    return {
      title: 'None rented out',
      message:
        'When you find a tenant or a buyer, mark the listing as rented or sold. It moves here and people stop calling.',
    };
  }
  return {
    title: `No ${filterName} listings`,
    message: 'Listings move here when their state changes.',
  };
}

/**
 * The nudge under a card on My listings, one thought to a line: how complete the
 * listing is and what to add next. Null when there is nothing left to add.
 */
export function listingCaption(listing: Listing): string | null {
  const strength = listingStrength(listing);
  if (!strength?.tip) return null;
  // The card has room for what to add, not for why.
  return `${strength.percent}% complete\n${strength.tip.replace(/ — .*$/, '.')}`;
}

/**
 * "2 BHK flat for rent in Vidyanagar", the title we suggest when posting, in a
 * row's words: "2 BHK flat, Vidyanagar". A title the owner wrote stays as written.
 */
export function shortTitle(title: string): string {
  return title.trim().replace(/^(.+) for (?:sale|rent) in ([A-Z].*)$/, '$1, $2');
}

/** What a row calls a listing. From its title: the owner's list does not give the number of bedrooms. */
export function ownListingName(listing: Pick<Listing, 'title' | 'localityPublic'>): string {
  const name = shortTitle(listing.title);
  const place = listing.localityPublic.trim();
  return name.toLowerCase().includes(place.toLowerCase()) ? name : `${name}, ${place}`;
}

/** "₹18,000 a month", "₹1.85 Cr" or "Price on request". */
export function ownListingPrice(listing: Listing): string {
  return listingPrice(listing).replace('/month', ' a month');
}

/** The Sell tab's few: live ones first, so a new draft does not push out a home buyers can see. */
export function hubListings(listings: readonly Listing[], count: number): Listing[] {
  const isLive = (listing: Listing) => listing.status === 'published';
  const ordered = [...listings.filter(isLive), ...listings.filter((listing) => !isLive(listing))];
  // The first is drawn large, so it should not be an empty photo while another has one.
  const large = ordered.find((listing) => isLive(listing) && listing.coverImageUrl);
  return (large ? [large, ...ordered.filter((listing) => listing !== large)] : ordered).slice(
    0,
    count,
  );
}

/** Leads nobody has called yet come first, larger; each part keeps the server's order, newest first. */
export function newLeadsFirst<T extends Pick<ReceivedContactReveal, 'status'>>(
  leads: readonly T[],
): T[] {
  return [
    ...leads.filter((lead) => lead.status === 'new'),
    ...leads.filter((lead) => lead.status !== 'new'),
  ];
}

/** "5 people", "1 person" or "No one", before "contacted you this month". `count` is from `askedThisMonth`. */
export function peopleCount(count: string): string {
  if (count === '0') return 'No one';
  return count === '1' ? '1 person' : `${count} people`;
}
