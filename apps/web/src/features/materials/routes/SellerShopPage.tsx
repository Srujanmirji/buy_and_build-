import { useEffect, useState } from 'react';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { data, Link, useParams, useSearchParams } from 'react-router';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { Skeleton } from '@buybuild/ui/Skeleton';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { fetchSellerShop } from '../../../shared/api/marketplace.api';
import { ApiError, loaded } from '../../../shared/api/problem';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { PUBLIC_PAGE_CACHE } from '../../../shared/lib/public-page-cache';
import { shouldRevalidateOnPathOnly } from '../../../shared/lib/revalidate';
import { DEFAULT_PLACE, useSelectedPlace } from '../../../shared/stores/location.store';
import { EnquireDialog, type EnquiryTarget } from '../components/EnquireDialog';
import { ProductRow } from '../components/ProductRow';
import { SellerMonogram } from '../components/SellerMonogram';
import { YourListLink } from '../components/YourListLink';

/**
 * Only whether the shop exists. The place asked about does not matter: a shop
 * that is real but serves somewhere else is told apart by its code.
 */
export async function loader({ params, request }: LoaderFunctionArgs) {
  await loaded(
    fetchSellerShop(params.sellerId ?? '', { pincode: DEFAULT_PLACE.pincode, limit: 1 }, visitorHeaders(request)).catch(
      (error: unknown) => {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
        if (error.code === 'SELLER_NOT_FOUND') throw data('There is no such seller.', { status: 404 });
      },
    ),
  );
  return null;
}

/** A new category or page is the same shop, and the page asks for its products itself. */
export { shouldRevalidateOnPathOnly as shouldRevalidate };

export { RouteErrorBoundary as ErrorBoundary };

export const meta: MetaFunction = () => [
  { title: 'Seller — Buy N Build Materials' },
  // What the page says depends on the visitor's own pincode, so it is not indexed.
  { name: 'robots', content: 'noindex, follow' },
];

/** The same shell for every visitor; the seller and the place are read in the browser. */
export function headers() {
  return { 'Cache-Control': PUBLIC_PAGE_CACHE };
}

const PAGE_SIZE = 24;

type State =
  | { status: 'loading' }
  | { status: 'not-here' }
  | { status: 'error'; message: string }
  | { status: 'ready'; page: SellerStorePage };

/**
 * One seller's page: everything they sell to the buyer's pincode, as price
 * ranges, with Enquire on every row and for the shop as a whole.
 *
 * The category filter and page live in the URL, so a seller's steel can be
 * shared as a link and the back button undoes the last filter.
 */
export function SellerShopPage() {
  const { sellerId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const place = useSelectedPlace();
  const category = searchParams.get('category');
  const pageNumber = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [enquiry, setEnquiry] = useState<EnquiryTarget | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    fetchSellerShop(sellerId, { pincode: place.pincode, category, page: pageNumber, limit: PAGE_SIZE })
      .then((page) => {
        if (cancelled) return;
        setState({ status: 'ready', page });
        document.title = `${page.seller.businessName} — Buy N Build Materials`;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) setState({ status: 'not-here' });
        else setState({ status: 'error', message: error instanceof Error ? error.message : 'Could not load this seller.' });
      });
    return () => {
      cancelled = true;
    };
  }, [sellerId, place.pincode, category, pageNumber, attempt]);

  /** Sets one filter in the URL; a new category starts at page one, and only a new page at the top. */
  const setParam = (name: 'category' | 'page', value: string | null) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name === 'category') next.delete('page');
      return next;
    }, { preventScrollReset: name === 'category' });
  };

  const seller = state.status === 'ready' ? state.page.seller : null;
  const lastPage = state.status === 'ready' ? Math.max(1, Math.ceil(state.page.total / state.page.limit)) : 1;

  return (
    <div className="bg-slate-50 min-h-screen pb-24 font-sans text-slate-900" data-testid="seller-shop-page">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 space-y-5">
        <nav aria-label="Breadcrumb" className="text-xs font-semibold text-slate-600">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link to="/materials" className="hover:underline">
                Materials
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="text-slate-900">
              {seller?.businessName ?? 'Seller'}
            </li>
          </ol>
        </nav>

        <YourListLink />

        {state.status !== 'ready' && <h1 className="sr-only">Seller</h1>}

        {state.status === 'not-here' && (
          <EmptyState
            title={`This seller does not serve ${place.pincode}`}
            description="They may not serve the place chosen in the header, or they are not selling right now."
            action={
              <Link
                to="/materials"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-xs font-black text-white no-underline"
              >
                See sellers near you
              </Link>
            }
          />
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

        {state.status === 'loading' && (
          <div role="status" aria-label="Loading seller" className="space-y-3">
            <Skeleton variant="rectangular" className="h-36 rounded-3xl" />
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} variant="rectangular" className="h-28 rounded-2xl" />
            ))}
          </div>
        )}

        {state.status === 'ready' && seller && (
          <>
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SellerMonogram name={seller.businessName} className="h-16 w-16 text-xl" />
                <div className="min-w-0 flex-1 sm:flex-[1_1_10rem]">
                  <h1 className="break-words font-heading text-2xl font-black text-slate-900 md:text-3xl">{seller.businessName}</h1>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-slate-600">
                    <span className="inline-flex items-center gap-1 text-emerald-800">
                      <MarketplaceIcon name="shield" className="h-3.5 w-3.5" />
                      Verified seller
                    </span>
                    <span>
                      {seller.productCount} {seller.productCount === 1 ? 'product' : 'products'} for {place.pincode}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEnquiry({ kind: 'seller', sellerId: seller.id, businessName: seller.businessName })}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 text-sm font-black text-white shadow-sm transition-colors hover:bg-[#C6421B] cursor-pointer"
                >
                  <MarketplaceIcon name="message" className="h-4 w-4" />
                  Enquire with this shop
                </button>
              </div>

              {seller.categories.length > 1 && (
                <ul className="mt-5 flex flex-wrap gap-2" aria-label="Filter by category">
                  <li>
                    <CategoryChip label="All" isActive={category === null} onClick={() => setParam('category', null)} />
                  </li>
                  {seller.categories.map((entry) => (
                    <li key={entry.slug}>
                      <CategoryChip
                        label={`${entry.name}${entry.productCount === undefined ? '' : ` · ${entry.productCount}`}`}
                        isActive={category === entry.slug}
                        onClick={() => setParam('category', entry.slug)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {state.page.items.length === 0 ? (
              <EmptyState
                title="Nothing here in this category"
                description="This seller has nothing in this category for your pincode right now."
                action={
                  <button
                    type="button"
                    onClick={() => setParam('category', null)}
                    className="min-h-11 rounded-full bg-primary px-5 text-xs font-black text-white cursor-pointer"
                  >
                    Show everything
                  </button>
                }
              />
            ) : (
              <ul className="space-y-3" aria-label={`Products from ${seller.businessName}`}>
                {state.page.items.map((item, index) => (
                  <ProductRow
                    key={item.skuCode}
                    priority={index < 3}
                    sellerId={seller.id}
                    item={{
                      skuCode: item.skuCode,
                      name: item.name,
                      brand: item.brandName,
                      category: item.category,
                      unit: item.unit,
                      imageUrl: item.imageUrl,
                      priceRange: item.priceRange,
                      inStock: item.inStock,
                    }}
                    onEnquire={() =>
                      setEnquiry({
                        kind: 'seller',
                        sellerId: seller.id,
                        businessName: seller.businessName,
                        product: { skuCode: item.skuCode, name: item.name, unit: item.unit },
                      })
                    }
                  />
                ))}
              </ul>
            )}

            {lastPage > 1 && (
              <nav aria-label="Pages" className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={pageNumber <= 1}
                  onClick={() => setParam('page', pageNumber - 1 <= 1 ? null : String(pageNumber - 1))}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-xs font-black text-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  ← Previous
                </button>
                <span className="text-xs font-bold text-slate-600">
                  Page {pageNumber} of {lastPage}
                </span>
                <button
                  type="button"
                  disabled={pageNumber >= lastPage}
                  onClick={() => setParam('page', String(pageNumber + 1))}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-xs font-black text-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </nav>
            )}
          </>
        )}
      </div>

      <EnquireDialog target={enquiry} pincode={place.pincode} onClose={() => setEnquiry(null)} />
    </div>
  );
}

function CategoryChip({ label, isActive, onClick }: { label: string; isActive: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      className={`min-h-11 rounded-full border px-3.5 text-xs font-bold transition-colors cursor-pointer ${
        isActive
          ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
      }`}
    >
      {label}
    </button>
  );
}

// Route module: the framework renders the default export for this path.
export default SellerShopPage;
