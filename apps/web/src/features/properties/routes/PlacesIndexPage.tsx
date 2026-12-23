import { publicUrl } from '../../../shared/lib/public-url';
import { Link } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import type { PlaceSummaryLink } from '@buybuild/contracts/types';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { fetchPlaceCities } from '../places.api';

/**
 * Every city with a page, as links.
 *
 * Mostly for the crawler: a city page nobody links to is a page nobody finds.
 * It doubles as a plain way for a person to see where we have listings — and,
 * by omission, where we do not yet.
 */
interface PlacesIndexLoaderData {
  cities: PlaceSummaryLink[];
  canonicalUrl: string;
}

export async function loader({ request }: LoaderFunctionArgs): Promise<PlacesIndexLoaderData> {
  const url = publicUrl(request);
  return {
    cities: await loaded(fetchPlaceCities(visitorHeaders(request))),
    canonicalUrl: `${url.origin}${url.pathname}`,
  };
}

export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: 'Property by city — Buy N Build' },
  {
    name: 'description',
    content: data?.cities.length
      ? `Homes, plots and commercial space for sale and rent in ${data.cities
          .slice(0, 5)
          .map((city) => city.name)
          .join(', ')}${data.cities.length > 5 ? ' and more' : ''}, listed on Buy N Build.`
      : 'Homes, plots and commercial space for sale and rent, listed on Buy N Build.',
  },
  ...(data ? [{ tagName: 'link', rel: 'canonical', href: data.canonicalUrl }] : []),
];

export function PlacesIndexPage({ loaderData }: { loaderData: PlacesIndexLoaderData }) {
  const { cities } = loaderData;

  return (
    <div className="bg-slate-50 min-h-screen pb-20" data-testid="places-index-page">
      <div className="bg-brand-ink text-white py-10 px-4 md:px-8 border-b border-emerald-950">
        <div className="max-w-7xl mx-auto space-y-1">
          <h1 className="font-heading font-black text-3xl md:text-4xl text-white tracking-tight">
            Property by city
          </h1>
          <p className="text-emerald-100/80 text-sm font-medium">
            Cities with enough live listings to browse. More appear as people list.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8">
        {cities.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-sm font-bold text-slate-700">No city has enough listings yet.</p>
            <p className="text-xs text-slate-600 mt-1">
              <Link to="/properties" className="underline">
                Browse every listing
              </Link>{' '}
              in the meantime.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cities.map((city) => (
              <li key={city.slug}>
                <Link
                  to={`/properties/in/${city.slug}`}
                  className="flex min-h-[44px] items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 hover:border-slate-300"
                >
                  <span className="font-heading font-black text-base text-slate-900">
                    {city.name}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    {city.total} listings
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PlacesIndexPage;

export { RouteErrorBoundary as ErrorBoundary };
