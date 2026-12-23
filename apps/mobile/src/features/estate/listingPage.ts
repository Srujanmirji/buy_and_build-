import type { PublicListing, Shortlist, UnavailableListing } from '@buybuild/contracts/types';
import { HELD_DOC_OPTIONS, KHATA_OPTIONS, visitLabel } from '@buybuild/utils/listing-form/post-review';
import { imageUri } from '../../lib/images.ts';
import { photoUrls } from './listingDisplay.ts';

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
    title: 'This property is no longer available',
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

/** Every live floor plan a phone can load, in upload order. */
export function floorPlanUrls(listing: Pick<PublicListing, 'floorPlans'>, baseUrl: string): string[] {
  return (listing.floorPlans ?? [])
    .map((plan) => imageUri(plan.url, baseUrl))
    .filter((uri): uri is string => uri !== null);
}

/** What the photo screens show: the photos, or the floor plans when asked for. */
export function mediaUrls(
  listing: Pick<PublicListing, 'photos' | 'coverImageUrl' | 'floorPlans'>,
  baseUrl: string,
  isPlans: boolean,
): string[] {
  return isPlans ? floorPlanUrls(listing, baseUrl) : photoUrls(listing, baseUrl);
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
