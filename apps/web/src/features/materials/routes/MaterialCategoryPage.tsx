import { useEffect, useState } from 'react';
import { data, Link, useParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import type { CatalogueFacet } from '@buybuild/contracts/types';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { fetchCatalogueFacets, fetchCataloguePage } from '../../../shared/api/orders.api';
import { ApiError, loaded } from '../../../shared/api/problem';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { CATEGORY_LABEL } from '../../../shared/lib/catalogue';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { categoryPath, findMaterialCategory } from '../categories';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

/**
 * Only whether the category exists, and its name for the title. One an admin
 * added is not in our own list, so its products are what say it is real.
 */
export async function loader({ params, request }: LoaderFunctionArgs) {
  const slug = params.categorySlug ?? '';
  const known = findMaterialCategory(slug);
  if (known) return { slug, name: known.label, description: known.description };

  const page = await loaded(
    fetchCataloguePage({ category: slug, limit: 1 }, visitorHeaders(request)).catch(
      (error: unknown) => {
        // The address is all we send that can be wrong: "doors-windows" is refused, not looked up.
        if (error instanceof ApiError && error.status === 400) return null;
        throw error;
      },
    ),
  );
  const sku = page?.items[0];
  if (!sku) throw data('There is no such category.', { status: 404 });
  return {
    slug: sku.category,
    name: sku.categoryName,
    description: `All types of ${sku.categoryName} products.`,
  };
}

export const meta: MetaFunction<typeof loader> = ({ data: category, matches }) =>
  category
    ? publicPageTags({
        title: `${category.name} — Buy N Build Materials`,
        description: `${category.description} Compare sellers and prices near you on Buy N Build.`,
        url: pageUrl(matches, categoryPath(category.slug)),
      })
    : [{ title: 'Category not found — Buy N Build' }, { name: 'robots', content: 'noindex' }];

export { RouteErrorBoundary as ErrorBoundary };

/** The same shell for every visitor, as the shelf itself is. */
export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

/** "kitchen_bath" for a category the page has no card for. */
function prettySlug(slug: string): string {
  const spaced = slug.replace(/_/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * One category's own page, between the home shelf and the full listing: what is
 * in it, how many products, and the brands to start from. It does not list
 * products itself — "View all" opens the shelf, already filtered.
 */
export function MaterialCategoryPage() {
  const { categorySlug = '' } = useParams();
  const place = useSelectedPlace();
  const known = findMaterialCategory(categorySlug);

  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ready'; total: number; brands: CatalogueFacet[]; serverName: string | null }
  >({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    // The server counts the brands over the whole category; a page of products only holds the first few.
    const shelf = { pincode: place.pincode, category: categorySlug };
    Promise.all([fetchCataloguePage({ ...shelf, limit: 1 }), fetchCatalogueFacets(shelf)])
      // Cards, not products: sizes of one product share a card on the shelf
      // this page opens, and the brands below are counted the same way.
      .then(([{ items, cardTotal: total }, facets]) => {
        if (cancelled) return;
        // Real brands by how much they carry; "Unbranded" is a catch-all, so it goes last.
        const brands = [...facets.brands].sort(
          (a, b) =>
            Number(a.slug === 'unbranded') - Number(b.slug === 'unbranded') ||
            b.count - a.count ||
            a.name.localeCompare(b.name),
        );
        setState({ status: 'ready', total, brands, serverName: items[0]?.categoryName ?? null });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'Could not load this category.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [place.pincode, categorySlug, attempt]);

  const title =
    known?.label ??
    CATEGORY_LABEL[categorySlug] ??
    (state.status === 'ready' ? state.serverName : null) ??
    prettySlug(categorySlug);
  const description = known?.description ?? `All types of ${title} products.`;
  const shelfPath = `/materials?category=${encodeURIComponent(categorySlug)}`;
  const heading = title;

  return (
    <div className="bg-slate-50 min-h-screen pb-24 font-sans text-slate-900">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-6">
        <nav aria-label="Breadcrumb" className="text-xs font-semibold text-slate-600">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link to="/" className="hover:underline">
                Home
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <Link to="/materials" className="hover:underline">
                Materials
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="text-slate-900">
              {heading}
            </li>
          </ol>
        </nav>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-800">
              <MarketplaceIcon name={known?.icon ?? 'box'} className="h-7 w-7" />
            </div>
            <div className="min-w-0 flex-[1_1_10rem]">
              <h1 className="break-words font-heading text-2xl font-black text-slate-900 md:text-3xl">
                {heading}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{description}</p>
              {state.status === 'ready' && state.total > 0 && (
                <p className="mt-2 text-xs font-bold text-slate-600">
                  {state.total} {state.total === 1 ? 'product' : 'products'}. Open one to see
                  whether anyone sells it in {place.pincode}.
                </p>
              )}
            </div>
          </div>
          {state.status === 'ready' && state.total > 0 && (
            <Link
              to={shelfPath}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--color-accent)] px-5 py-2.5 text-xs font-black text-white no-underline"
            >
              View all {state.total} {state.total === 1 ? 'product' : 'products'}
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </section>

        {state.status === 'loading' && (
          <div
            role="status"
            aria-label="Loading category"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} variant="rectangular" className="h-28 rounded-2xl" />
            ))}
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-bold text-rose-900"
          >
            {state.message}
            <button
              type="button"
              onClick={() => setAttempt((current) => current + 1)}
              className="min-h-11 rounded-full bg-rose-900 px-4 py-1.5 text-xs font-black text-white cursor-pointer"
            >
              Try again
            </button>
          </div>
        )}

        {state.status === 'ready' && state.total === 0 && (
          <EmptyState
            title="Nothing in this category yet"
            description={`No ${title.toLowerCase()} products are listed yet. Try another category.`}
            action={
              <Link
                to="/materials"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-xs font-black text-white no-underline"
              >
                Back to all materials
              </Link>
            }
          />
        )}

        {state.status === 'ready' && state.brands.length > 0 && (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl font-black text-slate-900">Shop by brand</h2>
                <p className="text-sm text-slate-600">Brands in {title}</p>
              </div>
              <Link
                to={shelfPath}
                className="text-xs font-bold text-[var(--color-primary)] hover:underline"
              >
                View all →
              </Link>
            </div>
            <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {state.brands.map((brand) => (
                <li key={brand.slug}>
                  <Link
                    to={`${shelfPath}&brand=${encodeURIComponent(brand.slug)}`}
                    className="flex h-full flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center no-underline transition hover:border-slate-300 hover:shadow-md"
                  >
                    <span className="max-w-full break-words text-sm font-black text-slate-900">{brand.name}</span>
                    <span className="text-xs font-semibold text-slate-600">
                      {brand.count} {brand.count === 1 ? 'product' : 'products'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default MaterialCategoryPage;
