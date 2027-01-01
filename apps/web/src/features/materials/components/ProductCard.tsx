import { Link } from 'react-router';
import { formatINRRange } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt, photoSrcSet } from '../../../shared/lib/photo-size';
import type { ProductRowItem } from './ProductRow';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { AddToListButton } from './AddToListButton';

interface ProductCardProps {
  item: ProductRowItem;
  onEnquire: () => void;
  /** The product picture loads first on the first cards only. */
  priority?: boolean;
  sellerId?: string;
}

const ACTION =
  'mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary-container transition-opacity hover:opacity-90';

/**
 * One product as a grid card, for the shelf's grid view: picture, brand,
 * name, its code (with "+N more" for a product with options), the price range
 * with GST, and one button. The same facts as the row, laid out to scan
 * across rather than down.
 */
export function ProductCard({ item, onEnquire, priority = false, sellerId }: ProductCardProps) {
  const isOrdering = useMaterialsOrdering();
  const isListable = !isOrdering && item.sellerCount !== 0;
  const href = `/materials/${encodeURIComponent(item.skuCode)}`;
  const label = item.brand === 'Unbranded' || item.brand === '' ? item.category : item.brand;

  return (
    <li
      data-testid="product-card"
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md"
    >
      <Link
        to={href}
        aria-label={`View details for ${item.name}`}
        className="relative flex aspect-square items-center justify-center overflow-hidden bg-[#ffffff]"
      >
        <ProductPicture
          src={photoAt(item.imageUrl, 480) ?? undefined}
          srcSet={photoSrcSet(item.imageUrl)}
          sizes="(min-width: 1024px) 300px, (min-width: 640px) 33vw, 50vw"
          category={item.category}
          subcategory={item.subcategory}
          alt={item.name}
          priority={priority}
          className="absolute inset-0 h-full w-full object-contain outline-none transition-transform duration-300 group-hover:scale-105"
          artClassName="h-1/2 w-1/2 transition-transform duration-300 group-hover:scale-110"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="truncate text-[10px] font-black uppercase tracking-widest text-slate-600">{label}</p>
        <h3 className="font-heading text-sm font-black leading-snug text-slate-900 line-clamp-2">
          <Link to={href} className="transition-colors hover:text-[var(--color-accent)]">
            {item.name}
          </Link>
        </h3>
        <p className="truncate text-[11px] font-semibold uppercase text-slate-600">
          SKU: {item.skuCode}
          {item.moreOptions ? (
            <span className="ml-1 font-bold normal-case text-[var(--color-accent)]" data-testid="more-options">
              +{item.moreOptions} more
            </span>
          ) : null}
        </p>

        <p className="mt-auto pt-2">
          {item.priceRange ? (
            <>
              <span className="block font-heading text-base font-black text-slate-900">{formatINRRange(item.priceRange)}</span>
              <span className="text-[11px] font-semibold text-slate-600">per {item.unit} incl. GST</span>
            </>
          ) : (
            <span className="text-xs font-bold text-slate-600">No seller near you yet</span>
          )}
        </p>
        {item.sellerCount !== undefined && item.sellerCount > 0 && (
          <p className="text-[11px] font-bold text-slate-600">
            {item.sellerCount} {item.sellerCount === 1 ? 'seller' : 'sellers'} near you
            {!item.inStock ? ' · out of stock now' : ''}
          </p>
        )}

        {item.priceRange && isListable ? (
          item.moreOptions ? (
            <Link to={href} aria-label={`Choose a size of ${item.name}`} className={`${ACTION} no-underline`}>
              Choose a size
            </Link>
          ) : (
            <AddToListButton skuCode={item.skuCode} name={item.name} sellerId={sellerId} className={ACTION} />
          )
        ) : item.priceRange ? (
          <button
            type="button"
            onClick={onEnquire}
            aria-label={`Enquire about ${item.name}`}
            className="mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary-container transition-opacity hover:opacity-90 cursor-pointer"
          >
            <MarketplaceIcon name="message" className="h-4 w-4" />
            Enquire
          </button>
        ) : (
          <Link
            to={href}
            className="mt-2 inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-3 text-xs font-black text-slate-800 no-underline hover:border-slate-900"
          >
            View
          </Link>
        )}
      </div>
    </li>
  );
}
