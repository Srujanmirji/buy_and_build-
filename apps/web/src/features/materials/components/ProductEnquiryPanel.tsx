import { Link } from 'react-router';
import { formatINRRange } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import type { MaterialSKU } from '../../../shared/types/materials';
import { sellerPath } from './SellersNearYou';

interface ProductEnquiryPanelProps {
  /** Every seller's row for this product, as the catalogue returned them. */
  offers: MaterialSKU[];
  unit: string;
  pincode: string;
  onEnquire: () => void;
  onAskTeam: () => void;
}

/**
 * The product page's buying box while ordering is off: the price range, who
 * sells it near the buyer (names only, never their prices) and Enquire now.
 */
export function ProductEnquiryPanel({ offers, unit, pincode, onEnquire, onAskTeam }: ProductEnquiryPanelProps) {
  const range = offers.find((offer) => offer.priceRange)?.priceRange ?? null;
  // One line per seller, even if the catalogue ever returns a seller twice.
  const sellers = [
    ...new Map(
      offers
        .filter((offer) => offer.offerId !== null && offer.sellerId)
        .map((offer) => [offer.sellerId as string, offer]),
    ).values(),
  ];

  if (range === null || sellers.length === 0) {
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

  return (
    <div data-testid="product-enquiry-panel">
      <div className="border-b border-outline-variant pb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Price range near you</p>
        <p className="mt-1 font-heading text-3xl font-black text-brand-ink">
          {formatINRRange(range)}
          <span className="ml-1 whitespace-nowrap text-sm font-semibold text-on-surface-variant">/ {unit} incl. GST</span>
        </p>
        <p className="mt-1 text-xs font-medium text-on-surface-variant">
          An estimate from {sellers.length === 1 ? 'the seller' : `${sellers.length} sellers`} serving {pincode}. The
          seller confirms the exact price when they call you.
        </p>
      </div>

      <button
        type="button"
        onClick={onEnquire}
        className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-6 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#C6421B] cursor-pointer"
      >
        <MarketplaceIcon name="message" className="h-4 w-4" />
        Enquire now
      </button>
      <p className="mt-2 text-center text-[11px] font-semibold text-on-surface-variant">
        Pick the sellers. They get your name and number and call you back.
      </p>

      <section className="mt-6 border-t border-outline-variant pt-5">
        <h2 className="font-heading text-sm font-black text-brand-ink">
          Sold near you by {sellers.length} {sellers.length === 1 ? 'seller' : 'sellers'}
        </h2>
        <ul className="mt-3 divide-y divide-outline-variant">
          {sellers.map((seller) => (
            <li key={seller.sellerId} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-on-surface">{seller.sellerName ?? 'Seller'}</p>
                <p className="text-xs text-on-surface-variant">{seller.inStock ? 'In stock' : 'Out of stock now'}</p>
              </div>
              <Link
                to={sellerPath(seller.sellerId as string)}
                className="shrink-0 text-xs font-extrabold text-primary hover:underline"
              >
                Their shop →
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
