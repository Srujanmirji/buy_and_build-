import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { StockingSellerList } from '@buybuild/contracts/types';
import { formatINR, formatINRRange } from '@buybuild/utils/formatters';
import { fetchSellersStocking } from '../../../shared/api/marketplace.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { withGstPaise } from '../../../shared/lib/catalogue';
import type { MaterialSKU } from '../../../shared/types/materials';
import { AddToListButton } from './AddToListButton';
import { MAX_ENQUIRY_SELLERS } from './EnquireDialog';
import { sellerPath } from './SellersNearYou';

type StockingSeller = StockingSellerList['items'][number];

interface ProductEnquiryPanelProps {
  /** Every seller's row for this product, as the catalogue returned them. */
  offers: MaterialSKU[];
  /** The product's code, for its sellers' prices and stock. */
  skuCode: string;
  /** The product's name, for the list button's spoken name. */
  name: string;
  /** The product's GST rate: every seller's price is before GST. */
  gstRateBp: number;
  /** The product's HSN code, when the catalogue has one. */
  hsnCode: string | null;
  unit: string;
  pincode: string;
  /**
   * Opens the enquiry: with only this seller ticked, from a seller's own
   * Enquire button; with null, every seller, up to the form's limit.
   */
  onEnquire: (sellerId: string | null) => void;
  onAskTeam: () => void;
}

/**
 * How the buyer can order the sellers. Kept in the URL, like every other sort;
 * an address with a sort no longer offered ("dispatch") opens on the first.
 */
export const SELLER_SORTS = [
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
] as const;
type SellerSort = (typeof SELLER_SORTS)[number]['value'];
const SORT_PARAM = 'sellers';

/**
 * The product page's buying box while ordering is off, GoBuildMart's way.
 *
 * Every seller near the buyer with their own price and stock. One of them is
 * picked (the cheapest in stock, until the buyer picks another), and the price
 * and stock at the top are that seller's. No dispatch time: there is no order
 * to send out, and delivery is agreed on the seller's call.
 *
 * Each seller has their own Enquire button, for a buyer who has chosen; the
 * big one asks all of them at once. Picking a seller only compares: it never
 * decides who gets the buyer's number. No phone numbers here: those come
 * through an enquiry.
 */
export function ProductEnquiryPanel({
  offers,
  skuCode,
  name,
  gstRateBp,
  hsnCode,
  unit,
  pincode,
  onEnquire,
  onAskTeam,
}: ProductEnquiryPanelProps) {
  const radioName = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = toSort(searchParams.get(SORT_PARAM));
  const range = offers.find((offer) => offer.priceRange)?.priceRange ?? null;
  // One line per seller, even if the catalogue ever returns a seller twice.
  const named = [
    ...new Map(
      offers
        .filter((offer) => offer.offerId !== null && offer.sellerId)
        .map((offer) => [offer.sellerId as string, offer]),
    ).values(),
  ];

  // Each seller's price and stock. Until they arrive (or if
  // they cannot be loaded) the box still shows the range and the names.
  const [priced, setPriced] = useState<StockingSeller[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pickedId, setPickedId] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setLoadError('');
    fetchSellersStocking(skuCode, pincode)
      .then((result) => {
        if (isCurrent) setPriced(result.items);
      })
      .catch((cause: unknown) => {
        if (isCurrent) {
          setPriced(null);
          setLoadError(cause instanceof Error ? cause.message : 'Could not load the sellers’ prices.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [skuCode, pincode, attempt]);

  const sellerCount = priced?.length ?? named.length;
  if (!isLoading && sellerCount === 0) {
    return (
      <div className="space-y-4" data-testid="product-enquiry-panel">
        <p className="font-heading text-2xl font-black text-brand-ink">No seller near {pincode} yet</p>
        <p className="text-sm font-medium text-on-surface-variant">
          Nobody who serves your pincode sells this yet. Our team can help you find it.
        </p>
        <button
          type="button"
          onClick={onAskTeam}
          className="min-h-[48px] w-full rounded-xl border border-outline bg-transparent px-5 text-sm font-extrabold text-brand-ink transition-colors hover:border-primary hover:bg-primary-fixed/60"
        >
          Ask our team
        </button>
      </div>
    );
  }

  const sorted = priced === null ? null : sortSellers(priced, sort);
  // The picked seller, or the cheapest one in stock, or failing that the cheapest.
  const picked =
    priced?.find((seller) => seller.id === pickedId) ??
    sortSellers(priced ?? [], 'price_asc').find((seller) => seller.inStock) ??
    sortSellers(priced ?? [], 'price_asc')[0] ??
    null;

  const changeSort = (value: string) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === 'price_asc') next.delete(SORT_PARAM);
        else next.set(SORT_PARAM, value);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  return (
    <div data-testid="product-enquiry-panel">
      <div className="border-b border-outline-variant pb-5">
        {picked !== null && picked.pricePaise != null ? (
          <>
            <p className="font-heading text-3xl font-black text-brand-ink" data-testid="selected-price">
              {formatINR(withGstPaise(picked.pricePaise, gstRateBp))}
              <span className="ml-1 inline-block text-sm font-semibold text-on-surface-variant">/ {unit} incl. GST</span>
            </p>
            <p className="mt-1 text-xs font-medium text-on-surface-variant">
              From <span className="font-bold text-on-surface">{picked.businessName}</span>
              {sellerCount > 1 ? ` · ${sellerCount} sellers serve ${pincode}` : ` · serves ${pincode}`}
            </p>
          </>
        ) : range !== null ? (
          <>
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Price range near you</p>
            <p className="mt-1 font-heading text-3xl font-black text-brand-ink">
              {formatINRRange(range)}
              <span className="ml-1 inline-block text-sm font-semibold text-on-surface-variant">/ {unit} incl. GST</span>
            </p>
          </>
        ) : (
          <div className="h-10 w-48 animate-pulse rounded-lg bg-surface-container" aria-hidden="true" />
        )}

        <SellerFacts seller={picked} unit={unit} hsnCode={hsnCode} gstRateBp={gstRateBp} />
      </div>

      {/* Adding to the list is the main button; asking about this one product stays beside it. */}
      <div className="mt-5 flex flex-wrap gap-3">
        {sellerCount > 0 && (
          <AddToListButton
            key={skuCode}
            skuCode={skuCode}
            name={name}
            className="inline-flex min-h-[52px] flex-[1_1_10rem] items-center justify-center gap-2 rounded-xl bg-primary-container px-6 text-sm font-extrabold text-on-primary-container shadow-sm transition-opacity hover:opacity-90"
          />
        )}
        <button
          type="button"
          onClick={() => onEnquire(null)}
          className="inline-flex min-h-[52px] flex-[1_1_10rem] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-extrabold text-slate-900 transition-colors hover:border-slate-900 cursor-pointer"
        >
          <MarketplaceIcon name="message" className="h-4 w-4" />
          {sellerCount > MAX_ENQUIRY_SELLERS
            ? `Enquire with ${MAX_ENQUIRY_SELLERS} sellers`
            : sellerCount > 1
              ? 'Enquire with all sellers'
              : 'Enquire now'}
        </button>
      </div>
      <p className="mt-2 text-center text-[11px] font-semibold text-on-surface-variant">
        {sellerCount > 1
          ? 'Or enquire with one seller below. They get your name and number and call you back.'
          : 'They get your name and number and call you back.'}
      </p>

      <section className="mt-6 border-t border-outline-variant pt-5" data-testid="product-sellers">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-black text-brand-ink">Available sellers ({sellerCount})</h2>
          {sorted !== null && sorted.length > 1 && (
            <label className="flex min-w-0 max-w-full items-center gap-2 text-xs font-bold text-on-surface-variant">
              <span className="sr-only">Sort sellers</span>
              <select
                value={sort}
                onChange={(event) => changeSort(event.target.value)}
                className="min-h-11 min-w-0 rounded-lg border border-outline-variant bg-white px-2 text-xs font-bold text-on-surface"
              >
                {SELLER_SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {loadError !== '' && (
          <p role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-rose-50 p-2 text-xs text-rose-900">
            <span>Prices could not be loaded.</span>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-11 font-bold underline">
              Try again
            </button>
          </p>
        )}

        {isLoading && priced === null ? (
          <div className="mt-3 space-y-2" aria-busy="true" aria-label="Loading sellers">
            {[0, 1].map((key) => (
              <div key={key} className="h-12 animate-pulse rounded-lg bg-surface-container" />
            ))}
          </div>
        ) : sorted !== null ? (
          <div className="mt-3" role="radiogroup" aria-label="Choose a seller">
            <ul className="space-y-2">
              {sorted.map((seller) => {
                const isPicked = seller.id === picked?.id;
                return (
                  <li
                    key={seller.id}
                    className={`rounded-xl border p-[min(0.75rem,3.5vw)] transition-colors ${
                      isPicked ? 'border-primary bg-primary-fixed/40' : 'border-outline-variant bg-white'
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-[min(0.75rem,3.5vw)]">
                      <input
                        type="radio"
                        name={radioName}
                        checked={isPicked}
                        onChange={() => setPickedId(seller.id)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]"
                      />
                      {/* Larger text leaves no room beside the price: the price goes under the name. */}
                      <span className="flex min-w-0 flex-1 flex-wrap gap-x-3">
                        <span className="min-w-0 flex-[1_1_6.5rem]">
                          <span className="block break-words text-sm font-bold text-on-surface">{seller.businessName}</span>
                          <span className="block text-xs text-on-surface-variant">{stockText(seller, unit)}</span>
                        </span>
                        {seller.pricePaise != null && (
                          <span className="ml-auto min-w-0 text-right font-heading text-base font-black text-brand-ink">
                            {formatINR(withGstPaise(seller.pricePaise, gstRateBp))}
                            <span className="block text-[11px] font-semibold text-on-surface-variant">/ {unit} incl. GST</span>
                          </span>
                        )}
                      </span>
                    </label>
                    <div className="ml-[calc(1rem+min(0.75rem,3.5vw))] mt-1 flex flex-wrap items-center justify-between gap-x-3">
                      <Link to={sellerPath(seller.id)} className="text-xs font-extrabold text-primary hover:underline">
                        Their shop →
                      </Link>
                      <button
                        type="button"
                        onClick={() => onEnquire(seller.id)}
                        aria-label={`Enquire with ${seller.businessName}`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3 text-xs font-extrabold text-[var(--color-accent)] transition-colors hover:bg-[var(--color-accent)] hover:text-white"
                      >
                        <MarketplaceIcon name="message" className="h-3.5 w-3.5" />
                        Enquire
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-outline-variant">
            {named.map((seller) => (
              <li key={seller.sellerId} className="flex flex-wrap items-center justify-between gap-x-3 py-2.5">
                <p className="min-w-0 flex-[1_1_6.5rem] break-words text-sm font-bold text-on-surface">{seller.sellerName ?? 'Seller'}</p>
                <Link
                  to={sellerPath(seller.sellerId as string)}
                  className="shrink-0 text-xs font-extrabold text-primary hover:underline"
                >
                  Their shop →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function toSort(value: string | null): SellerSort {
  return SELLER_SORTS.find((option) => option.value === value)?.value ?? 'price_asc';
}

/**
 * In stock always before out of stock: a cheap seller who has none is no
 * use at the top. Then by the sort asked for, a price nobody gave
 * last, and by name so the order never shuffles between visits.
 */
function sortSellers(sellers: StockingSeller[], sort: SellerSort): StockingSeller[] {
  const last = Number.MAX_SAFE_INTEGER;
  const key = (seller: StockingSeller) => {
    const price = seller.pricePaise ?? null;
    if (price === null) return last;
    return sort === 'price_desc' ? -price : price;
  };
  return [...sellers].sort(
    (a, b) =>
      Number(b.inStock) - Number(a.inStock) ||
      key(a) - key(b) ||
      a.businessName.localeCompare(b.businessName),
  );
}

/**
 * A seller's stock and dispatch as two tiles, then the HSN code and GST, the
 * way GoBuildMart shows them under the price. Used by the cart view and, with
 * no dispatch time, by the enquiry panel.
 */
export function SellerFacts({
  seller,
  unit,
  hsnCode,
  gstRateBp,
  hasDispatch = false,
}: {
  seller: StockingSeller | null;
  unit: string;
  hsnCode: string | null;
  gstRateBp: number;
  /** Only where buyers can order: a dispatch time is a promise about an order. */
  hasDispatch?: boolean;
}) {
  return (
    <>
      {seller !== null && (
        <dl className={`mt-4 grid gap-3 ${hasDispatch ? 'grid-cols-2' : ''}`} data-testid="picked-seller-facts">
          <div className="relative flex flex-col justify-center rounded-xl border border-outline-variant bg-white p-3 pl-11">
            <dt className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              <MarketplaceIcon name="box" className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
              Stock
            </dt>
            <dd className={`text-sm font-extrabold ${seller.inStock ? 'text-on-surface' : 'text-error'}`}>
              {stockTile(seller, unit)}
            </dd>
          </div>
          {hasDispatch && (
            <div className="relative flex flex-col justify-center rounded-xl border border-outline-variant bg-white p-3 pl-11">
              <dt className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                <MarketplaceIcon name="clock" className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" />
                Dispatch
              </dt>
              <dd className="text-sm font-extrabold text-on-surface">
                {seller.dispatchDays == null ? 'Ask the seller' : dispatchTile(seller.dispatchDays)}
              </dd>
            </div>
          )}
        </dl>
      )}

      <p
        className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant"
        data-testid="tax-strip"
      >
        {hsnCode ? (
          <span>
            HSN: <span className="font-bold text-on-surface">{hsnCode}</span>
          </span>
        ) : null}
        <span>
          GST: <span className="font-bold text-on-surface">{gstRateBp / 100}%</span>
        </span>
      </p>
    </>
  );
}

function stockText(seller: StockingSeller, unit: string) {
  if (!seller.inStock) return 'Out of stock now';
  if (seller.stockQty != null && seller.stockQty > 0) return `${seller.stockQty.toLocaleString('en-IN')} ${unit} in stock`;
  return 'In stock';
}

function stockTile(seller: StockingSeller, unit: string) {
  if (!seller.inStock) return 'Out of stock';
  if (seller.stockQty != null && seller.stockQty > 0) return `${seller.stockQty.toLocaleString('en-IN')} ${unit}`;
  return 'In stock';
}

function dispatchTile(days: number) {
  if (days === 0) return 'Same day';
  return `${days} ${days === 1 ? 'Day' : 'Days'}`;
}
