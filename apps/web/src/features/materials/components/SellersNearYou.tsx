import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { formatINRRange } from '@buybuild/utils/formatters';
import type { NearbySeller } from '@buybuild/contracts/types';
import { fetchSellersNearby } from '../../../shared/api/marketplace.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import type { EnquiryTarget } from './EnquireDialog';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt } from '../../../shared/lib/photo-size';
import { SellerMonogram } from './SellerMonogram';

interface SellersNearYouProps {
  pincode: string;
  onEnquire: (target: EnquiryTarget) => void;
}

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: NearbySeller[] };

/** The path of one seller's page, everything they sell. */
export function sellerPath(sellerId: string): string {
  return `/materials/sellers/${encodeURIComponent(sellerId)}`;
}

/**
 * "Sellers near you": the shops that serve the buyer's pincode, each with
 * three of its products as price ranges, an Enquire button and a link to its
 * whole page.
 *
 * Four states, as every list here has. Refetched when the buyer moves: the
 * sellers are the ones who reach this pincode.
 */
export function SellersNearYou({ pincode, onEnquire }: SellersNearYouProps) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    fetchSellersNearby(pincode)
      .then(({ items }) => {
        if (!cancelled) setState({ status: 'ready', items });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', message: error instanceof Error ? error.message : 'Could not load the sellers.' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pincode, attempt]);

  return (
    <section className="max-w-7xl mx-auto px-4 md:px-8 py-8" data-testid="sellers-near-you">
      <div>
        <h2 className="font-heading font-black text-lg md:text-xl text-slate-900">Sellers near you</h2>
        <p className="mt-0.5 text-xs text-slate-600 md:text-sm">
          Shops that serve {pincode}. Enquire with one, or open their page to see everything they sell.
        </p>
      </div>

      {state.status === 'loading' && (
        <div role="status" aria-label="Loading sellers" className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} variant="rectangular" className="h-80 rounded-3xl" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-900"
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

      {state.status === 'ready' && state.items.length === 0 && (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="text-sm font-black text-slate-900">No sellers serve {pincode} yet</p>
          <p className="mt-1 text-xs text-slate-600">
            If {pincode} is not your own pincode, set yours from the header. You can also{' '}
            <Link to="/seller" className="font-bold text-[var(--color-accent)] hover:underline">
              become the first seller here
            </Link>
            .
          </p>
        </div>
      )}

      {state.status === 'ready' && state.items.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {state.items.map((seller) => (
            <SellerCard key={seller.id} seller={seller} onEnquire={onEnquire} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SellerCard({ seller, onEnquire }: { seller: NearbySeller; onEnquire: (target: EnquiryTarget) => void }) {
  const href = sellerPath(seller.id);

  return (
    <li
      data-testid="seller-card"
      className="flex flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md"
    >
      <div className="flex flex-wrap items-center gap-3">
        <SellerMonogram name={seller.businessName} />
        <div className="min-w-0 flex-[1_1_8rem]">
          <h3 className="break-words font-heading text-base font-black leading-snug text-slate-900">
            <Link to={href} className="hover:text-[var(--color-accent)]">
              {seller.businessName}
            </Link>
          </h3>
          <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
            <MarketplaceIcon name="shield" className="h-3.5 w-3.5" />
            Verified seller · {seller.productCount} {seller.productCount === 1 ? 'product' : 'products'}
          </p>
        </div>
      </div>

      {seller.categories.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Sells">
          {seller.categories.map((category) => (
            <li key={category.slug} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {category.name}
            </li>
          ))}
        </ul>
      )}

      {/* Only what they have in stock is featured, which can be nothing. */}
      {seller.products.length > 0 && (
        <ul className="mt-3 flex-1 divide-y divide-slate-100 rounded-2xl border border-slate-100">
          {seller.products.map((product) => (
            <li key={product.skuCode} className="flex items-center gap-3 p-2.5">
              <Link
                to={`/materials/${encodeURIComponent(product.skuCode)}`}
                aria-label={product.name}
                className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-50 to-slate-100"
              >
                <ProductPicture
                  src={photoAt(product.imageUrl, 480) ?? undefined}
                  category={product.category}
                  alt={product.name}
                  className="max-h-full max-w-full object-contain p-1"
                  artClassName="h-10 w-10"
                />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900">{product.name}</p>
                <p className="text-[11px] font-black text-slate-700">
                  {formatINRRange(product.priceRange)}
                  <span className="font-semibold text-slate-600"> /{product.unit} incl. GST</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <button
          type="button"
          onClick={() => onEnquire({ kind: 'seller', sellerId: seller.id, businessName: seller.businessName })}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-4 text-xs font-black text-white shadow-sm transition-colors hover:bg-[#C6421B] cursor-pointer"
        >
          <MarketplaceIcon name="message" className="h-4 w-4" />
          Enquire
        </button>
        <Link
          to={href}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 px-4 text-xs font-black text-slate-800 no-underline hover:border-slate-900"
        >
          See all {seller.productCount} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </li>
  );
}
