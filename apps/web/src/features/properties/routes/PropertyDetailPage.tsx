import { publicUrl } from '../../../shared/lib/public-url';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { useEffect } from 'react';
import type { PlaceSummary, PublicListing, UnavailableListing } from '@buybuild/contracts/types';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { LISTING_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { breadcrumbs } from '../../../shared/lib/breadcrumbs';
import { placeName } from '../../../shared/lib/place-name';
import { listingMeta } from '../../../shared/lib/listing-structured-data';
import { formatArea, formatPropertyPrice, listedAreaSqft } from '@buybuild/utils/formatters';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import {
  fetchPublicListing,
  fetchSimilarListings,
  fetchUnavailableListing,
  recordListingView,
} from '../../../shared/api/listings-search.api';
import { PublicListingDetail } from '../components/PublicListingDetail';
import { UnavailableListingNotice } from '../components/UnavailableListingNotice';
import { fetchPlace, placeSlug } from '../places.api';

/**
 * The detail page for one listing, rendered on the server.
 *
 * This used to fetch in the browser after mounting, which meant the page a
 * crawler or a WhatsApp preview asked for arrived empty: no title, no price,
 * no locality, nothing to index or quote. Now the server has the listing
 * before it writes a byte of HTML.
 *
 * It also used to serve two sources. A slug matching `lodha-bellevue` or
 * `prestige-high-fields` rendered a hand-written fixture — gallery, amenities,
 * nearby landmarks, builder, possession date — and everything else fell
 * through to the database. None of those fields exist on a listing, so the
 * rich half could only ever render those two invented properties.
 */
interface PropertyDetailLoaderData {
  /** Null only when `unavailable` is set: a paused or expired listing has no public page, just a stub. */
  listing: PublicListing | null;
  unavailable: UnavailableListing | null;
  similar: PublicListing[];
  /** Live figures for the listing's locality; null when it has too few listings for a page. */
  place: PlaceSummary | null;
  canonicalUrl: string;
}

/** The locality's own summary, or null: extra, so a failure costs a section, not the page. */
function localityOf(listing: PublicListing | null, headers: HeadersInit): Promise<PlaceSummary | null> {
  const citySlug = listing ? placeSlug(listing.city) : '';
  const localitySlug = listing ? placeSlug(listing.localityPublic) : '';
  if (!citySlug || !localitySlug) return Promise.resolve(null);
  return fetchPlace(citySlug, localitySlug, headers).catch((): null => null);
}

export async function loader({
  params,
  request,
}: LoaderFunctionArgs): Promise<PropertyDetailLoaderData> {
  const code = params.propertySlug ?? '';
  const headers = visitorHeaders(request);
  const listingRead = loaded(fetchPublicListing(code, headers));
  const [listing, similar, place] = await Promise.all([
    listingRead,
    // Extra, not essential: if it fails the page loses a row of cards, not
    // the listing. A missing listing 404s below either way.
    fetchSimilarListings(code, headers).catch((): PublicListing[] => []),
    // Needs the listing's locality, so it follows the listing rather than waiting on similar.
    listingRead.then((found) => localityOf(found, headers), (): null => null),
  ]);

  /**
   * A listing that is not published is not found, and says so with a 404.
   *
   * It used to redirect to /properties, which reads to a crawler as "this page
   * moved there" and gets the whole list indexed under a dead listing's URL.
   */
  const url = publicUrl(request);

  if (!listing) {
    // Paused and expired have a stub; anything else stays a plain 404.
    const unavailable = await fetchUnavailableListing(code, headers).catch((): null => null);
    if (!unavailable) throw new Response('No such listing', { status: 404 });
    return { listing: null, unavailable, similar, place: null, canonicalUrl: `${url.origin}/properties/${unavailable.listingCode}` };
  }

  return {
    listing,
    unavailable: null,
    similar,
    place,
    canonicalUrl: `${url.origin}/properties/${listing.listingCode}`,
  };
}

export function headers() {
  return { 'Cache-Control': LISTING_PAGE_CACHE };
}

/** What the listing says about itself, in a search result or a shared link. */
function summarise(listing: PublicListing): string {
  const price =
    listing.purpose === 'sale'
      ? listing.salePricePaise
      : listing.monthlyRentPaise;

  const parts = [
    listing.bedrooms ? `${listing.bedrooms} BHK` : null,
    listing.propertyType.replace(/_/g, ' '),
    listing.purpose === 'sale' ? 'for sale' : 'for rent',
    `in ${placeName(listing.localityPublic, listing.city)}`,
  ];

  const facts = [
    price ? formatPropertyPrice(price) : null,
    listedAreaSqft(listing) ? formatArea(listedAreaSqft(listing) ?? 0) : null,
    listing.furnishing ? listing.furnishing.replace(/_/g, ' ') : null,
  ].filter(Boolean);

  return `${parts.filter(Boolean).join(' ')}. ${facts.join(' · ')}.`;
}

export const meta: MetaFunction<typeof loader> = ({ data }) => {
  if (!data) return [{ title: 'Listing not found — Buy N Build' }];

  const { listing, unavailable, canonicalUrl } = data;
  if (!listing) {
    return [
      { title: `${unavailable?.title ?? 'Listing'} is no longer available — Buy N Build` },
      { name: 'robots', content: 'noindex' },
    ];
  }
  const title = `${listing.title} — Buy N Build`;
  const description = summarise(listing);

  return [
    { title },
    { name: 'description', content: description },
    { tagName: 'link', rel: 'canonical', href: canonicalUrl },
    // A sold or rented page stays up for people holding the link, not for the index.
    ...(listing.isAvailable ? [] : [{ name: 'robots', content: 'noindex' }]),
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: listing.title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: canonicalUrl },
    ...(listing.coverImageUrl
      ? [{ property: 'og:image', content: new URL(listing.coverImageUrl, canonicalUrl).toString() }]
      : []),
    { name: 'twitter:card', content: listing.coverImageUrl ? 'summary_large_image' : 'summary' },
    breadcrumbs([
      { name: 'Buy N Build', url: `${new URL(canonicalUrl).origin}/` },
      { name: 'Properties', url: `${new URL(canonicalUrl).origin}/properties` },
      { name: listing.title, url: canonicalUrl },
    ]),
    ...listingMeta(listing, canonicalUrl, description),
  ];
};

export function PropertyDetailPage({ loaderData }: { loaderData: PropertyDetailLoaderData }) {
  const { listing, unavailable, similar, place } = loaderData;
  const countable = listing?.isAvailable === true;
  const code = listing?.listingCode;

  // From the browser, not the loader: the page is cached, and a count needs the viewer's session.
  useEffect(() => {
    if (countable && code) recordListingView(code);
  }, [countable, code]);

  if (!listing) {
    return unavailable ? <UnavailableListingNotice listing={unavailable} similar={similar} /> : null;
  }

  // Keyed: a similar listing opens on this same route, and its player and report form start fresh.
  return <PublicListingDetail key={listing.listingCode} listing={listing} similar={similar} locality={place} />;
}

// Route module: the framework renders the default export for this path.
export default PropertyDetailPage;

/**
 * A failure here renders inside the shell, not instead of it: the header,
 * footer and navigation stay, so a visitor who hits a dead listing can go
 * somewhere else.
 */
export { RouteErrorBoundary as ErrorBoundary };
