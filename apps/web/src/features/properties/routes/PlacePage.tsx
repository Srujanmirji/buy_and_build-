import { publicUrl } from '../../../shared/lib/public-url';
import { Link, redirect } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import type { PlaceSummary } from '@buybuild/contracts/types';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { formatINR } from '@buybuild/utils/formatters';
import { LISTING_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { breadcrumbs } from '../../../shared/lib/breadcrumbs';
import { PropertyCard } from '../components/PropertyCard';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { fetchPlace } from '../places.api';

/**
 * A city or a locality, as its own page: /properties/in/hubballi and
 * /properties/in/hubballi/vidyanagar.
 *
 * This is why server rendering came first. Someone searching "flats in
 * Vidyanagar Hubballi" lands here, and a search engine can only send them if
 * it can read the page. Everything on it is worked out from live listings —
 * the counts, the medians, which localities get a link. Nothing is typed in by
 * hand, so nothing can be wrong in the way the old Hyderabad price box was.
 */
interface PlaceLoaderData {
  place: PlaceSummary;
  canonicalUrl: string;
}

export async function loader({ params, request }: LoaderFunctionArgs): Promise<PlaceLoaderData> {
  const place = await loaded(
    fetchPlace(params.citySlug ?? '', params.localitySlug, visitorHeaders(request)),
  );

  // Too few listings is the same answer as no such place. The server decides
  // the threshold; a page it declines is a 404, never an empty page.
  if (!place) throw new Response('No page for that place yet', { status: 404 });

  // An old spelling, /properties/in/bangalore, moves for good to the city's own address.
  if (place.citySlug !== params.citySlug) {
    const path = ['/properties/in', place.citySlug, params.localitySlug].filter(Boolean).join('/');
    throw redirect(`${path}${new URL(request.url).search}`, 301);
  }

  const path = ['/properties/in', place.citySlug, place.localitySlug].filter(Boolean).join('/');
  return { place, canonicalUrl: `${publicUrl(request).origin}${path}` };
}

export function headers() {
  return { 'Cache-Control': LISTING_PAGE_CACHE };
}

/** "Vidyanagar, Hubballi" or "Hubballi". */
function placeName(place: PlaceSummary): string {
  return place.locality ? `${place.locality}, ${place.city}` : place.city;
}

function describe(place: PlaceSummary): string {
  const counts = [
    place.saleCount ? `${place.saleCount} for sale` : null,
    place.rentCount ? `${place.rentCount} for rent` : null,
  ].filter(Boolean);

  const rate =
    place.medianPricePerSqftPaise !== null
      ? ` Median asking price ${formatINR(place.medianPricePerSqftPaise)} per sq ft.`
      : '';

  const nearby = place.localities.slice(0, 3).map((link) => link.name);
  const browse = nearby.length
    ? ` Also see ${nearby.join(', ')}${place.localities.length > 3 ? ' and more' : ''}.`
    : '';

  return `${place.total} properties in ${placeName(place)} — ${counts.join(', ')}.${rate}${browse}`;
}

export const meta: MetaFunction<typeof loader> = ({ data }) => {
  if (!data) return [{ title: 'Place not found — Buy N Build' }];

  const { place, canonicalUrl } = data;
  const title = `Property for sale and rent in ${placeName(place)} — Buy N Build`;
  const description = describe(place);

  return [
    { title },
    { name: 'description', content: description },
    { tagName: 'link', rel: 'canonical', href: canonicalUrl },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: canonicalUrl },
    breadcrumbs([
      { name: 'Buy N Build', url: `${new URL(canonicalUrl).origin}/` },
      { name: 'Property by city', url: `${new URL(canonicalUrl).origin}/properties/in` },
      {
        name: place.city,
        url: `${new URL(canonicalUrl).origin}/properties/in/${place.citySlug}`,
      },
      ...(place.locality ? [{ name: place.locality, url: canonicalUrl }] : []),
    ]),
  ];
};

export function PlacePage({ loaderData }: { loaderData: PlaceLoaderData }) {
  const { place } = loaderData;
  const name = placeName(place);

  // Into the search, with the place already chosen — the filters live there.
  const searchHref = `/properties?${new URLSearchParams({
    city: place.city,
    ...(place.locality ? { q: place.locality } : {}),
  })}`;

  return (
    <div className="bg-slate-50 min-h-screen pb-20" data-testid="place-page">
      <div className="bg-brand-ink text-white py-10 px-4 md:px-8 border-b border-emerald-950">
        <div className="max-w-7xl mx-auto space-y-4">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-emerald-100/80">
              <li>
                <Link to="/properties/in" className="hover:text-white underline-offset-2 hover:underline">
                  Properties by city
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                {place.locality ? (
                  <Link
                    to={`/properties/in/${place.citySlug}`}
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {place.city}
                  </Link>
                ) : (
                  <span aria-current="page">{place.city}</span>
                )}
              </li>
              {place.locality && (
                <>
                  <li aria-hidden="true">/</li>
                  <li aria-current="page">{place.locality}</li>
                </>
              )}
            </ol>
          </nav>

          <div className="space-y-1">
            <h1 className="font-heading font-black text-3xl md:text-4xl text-white tracking-tight">
              Property in {name}
            </h1>
            <p className="text-emerald-100/80 text-sm font-medium">
              {place.total} live listings
              {place.saleCount > 0 && ` · ${place.saleCount} for sale`}
              {place.rentCount > 0 && ` · ${place.rentCount} for rent`}
            </p>
          </div>

          {/* Only numbers the listings support. With too few to give a fair
              median, the server sends none, and nothing is shown in its place. */}
          {(place.medianPricePerSqftPaise !== null || place.medianMonthlyRentPaise !== null) && (
            <dl className="flex flex-wrap gap-3">
              {place.medianPricePerSqftPaise !== null && (
                <div className="rounded-xl bg-[#F9F9F9]/10 px-4 py-3">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-emerald-100/80 dark:text-emerald-100">
                    Median asking price
                  </dt>
                  <dd className="font-heading font-black text-xl text-white">
                    {formatINR(place.medianPricePerSqftPaise)}
                    <span className="text-sm font-bold text-emerald-100/80 dark:text-emerald-100"> per sq ft</span>
                  </dd>
                </div>
              )}
              {place.medianMonthlyRentPaise !== null && (
                <div className="rounded-xl bg-[#F9F9F9]/10 px-4 py-3">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-emerald-100/80 dark:text-emerald-100">
                    Median rent
                  </dt>
                  <dd className="font-heading font-black text-xl text-white">
                    {formatINR(place.medianMonthlyRentPaise)}
                    <span className="text-sm font-bold text-emerald-100/80 dark:text-emerald-100"> a month</span>
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-8 space-y-4" aria-labelledby="place-listings-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="place-listings-heading" className="font-heading font-black text-lg text-slate-900">
              Newest in {place.locality ?? place.city}
            </h2>
            <Link to={searchHref} className="text-sm font-bold text-slate-900 underline underline-offset-2">
              Search all {place.total} with filters
            </Link>
          </div>

          {place.listings.map((listing) => (
            <PropertyCard key={listing.id} listing={listing} />
          ))}
        </section>

        {place.localities.length > 0 && (
          <aside className="lg:col-span-4" aria-labelledby="place-localities-heading">
            <h2 id="place-localities-heading" className="font-heading font-black text-base text-slate-900">
              {place.locality ? `More of ${place.city}` : `Localities in ${place.city}`}
            </h2>
            <ul className="mt-3 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {place.localities.map((link) => (
                <li key={link.slug}>
                  <Link
                    to={`/properties/in/${place.citySlug}/${link.slug}`}
                    className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
                  >
                    <span>{link.name}</span>
                    <span className="text-xs font-semibold text-slate-600">{link.total} listings</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PlacePage;

/**
 * A failure here renders inside the shell: a visitor who followed a link to a
 * place with no page yet can still go somewhere else.
 */
export { RouteErrorBoundary as ErrorBoundary };
