import { Link } from 'react-router';
import { formatINRRange } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt } from '../../../shared/lib/photo-size';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { AddToListButton } from './AddToListButton';

export interface ProductRowItem {
  skuCode: string;
  name: string;
  /** Shown above the name; "Unbranded" falls back to the category. */
  brand: string;
  category: string;
  subcategory?: string | null;
  specification?: string;
  unit: string;
  imageUrl?: string | null;
  priceRange: { lowPaise: number; highPaise: number } | null | undefined;
  /** How many sellers near the buyer sell it. Left out on one seller's page. */
  sellerCount?: number;
  inStock: boolean;
  /** For a product with options: how many more sizes or grades this card stands for. */
  moreOptions?: number;
}

interface ProductRowProps {
  item: ProductRowItem;
  onEnquire: () => void;
  /** The product picture loads first on the first rows only. */
  priority?: boolean;
  /** Set on one seller's page: adding from there remembers that shop. */
  sellerId?: string;
}

/** Ink on orange for the list's buttons: white on it does not reach 4.5:1. */
const LIST_ACTION =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-container px-5 text-xs font-black text-on-primary-container shadow-sm transition-opacity hover:opacity-90';

/**
 * One product as a row: picture, name and brand, price range, and one button.
 *
 * Rows rather than a grid of cards, so a buyer can scan names and ranges down
 * one line instead of across a wall of near-identical tiles. Only a range is
 * ever shown — never one seller's exact price.
 */
export function ProductRow({ item, onEnquire, priority = false, sellerId }: ProductRowProps) {
  const isOrdering = useMaterialsOrdering();
  // Nothing nobody here sells goes on the list.
  const isListable = !isOrdering && item.sellerCount !== 0;
  const href = `/materials/${encodeURIComponent(item.skuCode)}`;
  const label = item.brand === 'Unbranded' || item.brand === '' ? item.category : item.brand;

  return (
    <li
      data-testid="product-row"
      className="group flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-slate-300 hover:shadow-md sm:flex-row sm:flex-wrap sm:items-center sm:gap-4"
    >
      {/* The 18rem makes the price drop below the name once the text is enlarged. */}
      <div className="flex min-w-0 flex-1 items-center gap-3 sm:flex-[1_1_18rem] sm:gap-4">
        <Link
          to={href}
          aria-label={`View details for ${item.name}`}
          className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#ffffff] sm:h-24 sm:w-24"
        >
          <ProductPicture
            src={photoAt(item.imageUrl, 480) ?? undefined}
            category={item.category}
            subcategory={item.subcategory}
            alt={item.name}
            priority={priority}
            className="h-full w-full object-contain outline-none transition-transform duration-300 group-hover:scale-105"
            artClassName="h-16 w-16 transition-transform duration-300 group-hover:scale-110 sm:h-20 sm:w-20"
          />
        </Link>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-[10px] font-black uppercase tracking-widest text-slate-600">{label}</p>
          <h3 className="font-heading text-sm font-black leading-snug text-slate-900 line-clamp-2 sm:text-base">
            <Link to={href} className="transition-colors hover:text-[var(--color-accent)]">
              {item.name}
            </Link>
          </h3>
          {item.moreOptions ? (
            <p className="text-xs font-bold text-slate-600">
              <span className="rounded-md bg-primary-fixed px-1.5 py-0.5 text-[var(--color-accent)]" data-testid="more-options">
                +{item.moreOptions} more
              </span>{' '}
              {item.moreOptions + 1} options · choose on the product page
            </p>
          ) : item.specification ? (
            <p className="truncate text-xs font-medium text-slate-600">{item.specification}</p>
          ) : null}
          <p className="flex flex-wrap items-center gap-x-2 text-[11px] font-bold text-slate-600">
            {item.sellerCount !== undefined && item.sellerCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <MarketplaceIcon name="users" className="h-3.5 w-3.5 text-slate-400" />
                {item.sellerCount} {item.sellerCount === 1 ? 'seller' : 'sellers'} near you
              </span>
            )}
            {!item.inStock && item.priceRange && <span className="text-slate-600">Out of stock now</span>}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:ml-auto sm:w-64 sm:max-w-full sm:shrink-0 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
        <p className="flex-[1_1_6.5rem] text-left sm:flex-none sm:text-right">
          {item.priceRange ? (
            <>
              <span className="block font-heading text-lg font-black leading-tight text-slate-900">
                {formatINRRange(item.priceRange)}
                {item.sellerCount === 0 && (
                  <span className="ml-0.5 text-[11px] font-semibold text-slate-600">/{item.unit} incl. GST</span>
                )}
              </span>
              <span className="text-[11px] font-semibold text-slate-600">
                {item.sellerCount === 0 ? 'Estimated price' : `per ${item.unit} incl. GST · estimated range`}
              </span>
            </>
          ) : (
            <span className="text-xs font-bold text-slate-600">No seller near you yet</span>
          )}
        </p>
        {item.priceRange && isListable ? (
          item.moreOptions ? (
            <Link to={href} aria-label={`Choose a size of ${item.name}`} className={`${LIST_ACTION} no-underline`}>
              Choose a size
            </Link>
          ) : (
            <AddToListButton skuCode={item.skuCode} name={item.name} sellerId={sellerId} className={LIST_ACTION} />
          )
        ) : item.priceRange ? (
          <button
            type="button"
            onClick={onEnquire}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 text-xs font-black text-white shadow-sm transition-colors hover:bg-[#C6421B] cursor-pointer"
          >
            <MarketplaceIcon name="message" className="h-4 w-4" />
            Enquire now
          </button>
        ) : (
          <Link
            to={href}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-5 text-xs font-black text-slate-800 no-underline hover:border-slate-900"
          >
            View
          </Link>
        )}
      </div>
    </li>
  );
}
