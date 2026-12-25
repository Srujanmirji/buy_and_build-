import type { PublicListing, Shortlist, UnavailableListing } from '@buybuild/contracts/types';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';
import { HELD_DOC_OPTIONS, KHATA_OPTIONS, visitLabel } from '@buybuild/utils/listing-form/post-review';
import { formatArea, formatINR, listedAreaSqft } from '@buybuild/utils/formatters';
import { floorLabel, humanise, ratePerSqft } from '@buybuild/utils/listing-facts';
import { COMMERCIAL_TYPES } from '@buybuild/utils/listing-form/listing-request';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';
import { formatMemberSince, postedAgo } from '../../lib/dates.ts';
import { shortType } from './listingCard.ts';
import {
  dealLabel,
  detailFacts,
  labelledPhotos,
  listingPhotos,
  listingSpecs,
  type LabelledPhoto,
  pricePerSqft,
  rentTerms,
  sellerBadge,
  unavailableLabel,
} from './listingDisplay.ts';

/**
 * What the property page decides beyond the bare facts: the stub of a paused
 * or expired listing, what counts as a view, the papers and visit times the
 * poster gave, and floor plans. Plain functions so each is tested without a
 * renderer. The website's words are reused, so a listing reads the same.
 */

/** A view counts for an open, live listing that is not the viewer's own. */
export function shouldRecordView(listing: Pick<PublicListing, 'isAvailable'> | undefined, isOwn: boolean): boolean {
  return listing?.isAvailable === true && !isOwn;
}

/**
 * What sharing a home sends: its title and the website's page for it; without a
 * site address set, the words alone. The link is in the words because Android
 * shares only those and drops `url`.
 */
export function shareMessage(listing: Pick<PublicListing, 'title' | 'listingCode'>, siteUrl: string): string {
  return siteUrl
    ? `${listing.title} — ${siteUrl.replace(/\/+$/, '')}/properties/${listing.listingCode}`
    : `${listing.title} (${listing.listingCode}) on Buy N Build`;
}

/** What the "no longer available" page says: a link or saved item may land here long after the poster paused it. */
export function unavailableCopy(stub: UnavailableListing): { title: string; message: string } {
  const place = `${stub.localityPublic}, ${stub.city}`;
  return {
    title: 'This home is no longer listed',
    message:
      stub.reason === 'expired'
        ? `${stub.title} in ${place} is no longer listed. The listing has expired, and the poster is not taking enquiries.`
        : `${stub.title} in ${place} is temporarily unavailable. The poster has paused it and is not taking enquiries right now.`,
  };
}

/**
 * What the page shows when the public listing did not load. A 404 may be a
 * paused or expired listing (its stub explains) or one that is truly gone, so
 * the stub is asked for before settling on either; anything else is an error.
 */
export type MissingView = 'checking' | 'stub' | 'gone' | 'error';

export function missingView(
  isNotFound: boolean,
  stub: { isPending: boolean; isError: boolean; data: UnavailableListing | null | undefined },
): MissingView {
  if (!isNotFound) return 'error';
  if (stub.isPending) return 'checking';
  if (stub.isError) return 'error';
  return stub.data ? 'stub' : 'gone';
}

/** The pill on a Saved row for a home that has dropped out of search. */
export function goneBadge(stub: Pick<UnavailableListing, 'reason'>): string {
  return stub.reason === 'paused' ? 'Paused' : 'No longer listed';
}

/**
 * When to visit and the papers the poster says they hold, in their own words.
 * Nothing private: the same rows the website shows under its details.
 */
export function listingPapers(
  listing: Pick<PublicListing, 'visitAvailability' | 'legalDocs' | 'reraApproved' | 'listedBy'>,
): { label: string; value: string }[] {
  const poster = listing.listedBy ?? 'poster';
  const stated = `(as stated by the ${poster})`;
  const held = HELD_DOC_OPTIONS.filter((option) => listing.legalDocs?.[option.value] === true).map((option) => option.label);
  const khata = listing.legalDocs?.khata;
  const khataName = khata && khata !== 'none' ? (KHATA_OPTIONS.find((option) => option.value === khata)?.label ?? khata) : null;
  const rows: [string, string | null][] = [
    ['Visits', listing.visitAvailability ? visitLabel(listing.visitAvailability) : null],
    [`${poster.charAt(0).toUpperCase()}${poster.slice(1)} says they have`, held.length > 0 ? held.join(', ') : null],
    ['Khata', khataName ? `${khataName} ${stated}` : null],
    ['RERA approved layout', listing.reraApproved == null ? null : `${listing.reraApproved ? 'Yes' : 'No'} ${stated}`],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null).map(([label, value]) => ({ label, value }));
}

/** The owner's YouTube link in its one safe form; null for anything else, so only YouTube is ever opened. */
export function youtubeLink(listing: Pick<PublicListing, 'videoUrl'>): string | null {
  return listing.videoUrl ? normaliseYouTubeUrl(listing.videoUrl) : null;
}

/** Every live floor plan a phone can load, in upload order. */
export function floorPlanUrls(listing: Pick<PublicListing, 'floorPlans'>, baseUrl: string): string[] {
  return labelledPhotos(listing.floorPlans ?? [], baseUrl).map((plan) => plan.uri);
}

/** What the photo screens show, with labels: the photos, or the floor plans when asked for. */
export function mediaPhotos(
  listing: Pick<PublicListing, 'photos' | 'coverImageUrl' | 'floorPlans'>,
  baseUrl: string,
  isPlans: boolean,
): LabelledPhoto[] {
  return isPlans ? labelledPhotos(listing.floorPlans ?? [], baseUrl) : listingPhotos(listing, baseUrl);
}

export function mediaUrls(
  listing: Pick<PublicListing, 'photos' | 'coverImageUrl' | 'floorPlans'>,
  baseUrl: string,
  isPlans: boolean,
): string[] {
  return mediaPhotos(listing, baseUrl, isPlans).map((photo) => photo.uri);
}

/** One row of the Saved tab: a live home, or one that dropped out of search. */
export type SavedRow = { kind: 'live'; listing: PublicListing } | { kind: 'gone'; stub: UnavailableListing };

/** Live homes first, newest saved first as the server sends them, then the ones no longer listed. */
export function savedRows(shortlist: Pick<Shortlist, 'items' | 'noLongerListed'> | undefined): SavedRow[] {
  return [
    ...(shortlist?.items ?? []).map((listing): SavedRow => ({ kind: 'live', listing })),
    ...(shortlist?.noLongerListed ?? []).map((stub): SavedRow => ({ kind: 'gone', stub })),
  ];
}

/** What a screen reader hears for a row that dropped out: why, which home, where. */
export function goneLabel(stub: UnavailableListing): string {
  return `${goneBadge(stub)}. ${stub.title}, ${stub.localityPublic}, ${stub.city}`;
}

/** Null when the server says 404 (no such stub); any other failure is still a failure. */
export async function nullWhenNotFound<T>(request: () => Promise<T>): Promise<T | null> {
  try {
    return await request();
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) return null;
    throw error;
  }
}

/** Starts a request nobody waits for: a throw or a rejection (a 5xx, no signal) never reaches the page. */
export function fireAndForget(request: () => Promise<unknown>): void {
  try {
    request().catch((): null => null);
  } catch {
    // Nothing to tell the viewer: a missed view count is not their problem.
  }
}

type Fact = { label: string; value: string };
const given = (rows: [string, string | null | undefined][]): Fact[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

const LISTED_BY: Record<NonNullable<PublicListing['listedBy']>, string> = {
  owner: 'Listed by the owner',
  agent: 'Listed by an agent',
  builder: 'Listed by the builder',
};

/** Under the home's name: "Hubballi · Listed by the owner". A home off the market says so instead. */
export function listedLine(listing: PublicListing): string {
  // Without a locality the home's name already ends in the city.
  const city = listing.localityPublic.trim() ? listing.city.trim() : null;
  const status = listing.isAvailable
    ? listing.listedBy && LISTED_BY[listing.listedBy]
    : `${unavailableLabel(listing)}, no longer available`;
  return [city, status].filter(Boolean).join(' · ');
}

const ROLE: Record<NonNullable<PublicListing['listedBy']>, string> = { owner: 'Owner of', agent: 'Agent for', builder: 'Builder of' };

/** Under the poster's name once their number shows: "Owner of this villa". */
export function posterLine(listing: PublicListing): string {
  const home = listing.propertyType === 'pg' ? 'PG' : shortType(listing.propertyType);
  const role = listing.listedBy ? ROLE[listing.listedBy] : 'Contact for';
  return `${role} this ${home}`;
}

/** The large numbers on the page: bedrooms, bathrooms and area, only those the poster gave. */
export function homeStats(listing: PublicListing): { value: string; label: string }[] {
  const area = listedAreaSqft(listing) ?? listing.plotAreaSqft;
  return given([
    [listing.bedrooms === 1 ? 'Bedroom' : 'Bedrooms', listing.bedrooms ? String(listing.bedrooms) : null],
    [listing.bathrooms === 1 ? 'Bathroom' : 'Bathrooms', listing.bathrooms ? String(listing.bathrooms) : null],
    ['Square feet', area ? formatArea(area).replace(' sq.ft', '') : null],
  ]);
}

/**
 * Up to three tiles under the price, by kind of property; one with nothing to
 * say is dropped. A PG has none: its rooms and beds say it (`pgRoomCards`).
 */
export function headlineTiles(listing: PublicListing): { value: string; label: string }[] {
  if (listing.propertyType === 'pg') return [];
  const rate = ratePerSqft(listing);
  const perSqft: [string, string | null] = ['Per sq ft', rate ? formatINR(rate * 100) : null];
  if (LAND_TYPES.has(listing.propertyType)) {
    // Its area is in the plot drawing.
    return given([perSqft, ['Facing', listing.facing ? humanise(listing.facing) : null]]);
  }
  if (!COMMERCIAL_TYPES.has(listing.propertyType)) return homeStats(listing);
  const { propertyFloor: floor, totalFloors } = listing;
  const onFloor = floor != null && totalFloors ? `${floor || 'Ground'} of ${totalFloors}` : floorLabel(floor, null);
  const area = homeStats({ ...listing, bedrooms: null, bathrooms: null });
  return [...area, ...given([['Floor', onFloor], perSqft])];
}

const NO_AGE = new Set<PublicListing['propertyType']>(['plot', 'agricultural', 'pg']);

function homeAge(listing: PublicListing): string | null {
  const years = listing.propertyAgeYears;
  if (years == null || NO_AGE.has(listing.propertyType)) return null;
  if (years === 0) return 'Under a year';
  return years === 1 ? '1 year' : `${years} years`;
}

/** The four facts under "About this home", in the design's order. */
export function aboutFacts(listing: PublicListing): Fact[] {
  const spec = (label: string) => listingSpecs(listing).find((entry) => entry.label === label)?.value;
  return given([
    ['Facing', spec('Facing')?.replace(/ facing$/, '')],
    ['Parking', spec('Parking')],
    ['Age', homeAge(listing)],
    ['Price per sq ft', pricePerSqft(listing)?.replace(' / sq.ft', '')],
  ]);
}

const IN_STATS = new Set(['Bedrooms', 'Bathrooms', 'Area']);

/** Everything else the page has always said, for its "More details" list. */
export function moreFacts(listing: PublicListing, now: Date): Fact[] {
  const badge = sellerBadge(listing);
  const posted = postedAgo(listing.publishedAt, now);
  return [
    ...detailFacts(listing).filter((fact) => !IN_STATS.has(fact.label)),
    ...given([
      ['Other costs', rentTerms(listing)],
      ['Listed as', dealLabel(listing)],
      ['Posted', posted && posted.charAt(0).toUpperCase() + posted.slice(1)],
      ['Posted by', listing.sellerName],
      ['On Buy N Build since', formatMemberSince(listing.sellerSince)?.replace('Member since ', '')],
      // Only what was checked, in the website's words.
      ['Checked', badge?.isVerified ? badge.label : null],
    ]),
  ];
}
