import { Link } from 'react-router';
import { formatINRRange } from '@buybuild/utils/formatters';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt } from '../../../shared/lib/photo-size';
import { QUANTITY_MAX, isQuantity, type EnquiryItem } from '../enquiry-list';

/** What the catalogue says about one listed product at this place. */
export interface ListedProduct {
  name: string;
  unit: string;
  category: string;
  subcategory?: string | null;
  imageUrl?: string | null;
  priceRange?: { lowPaise: number; highPaise: number } | null;
  shopCount: number;
}

export const quantityBoxId = (skuCode: string) => `quantity-${skuCode}`;

/** Units are free text; only the words that take a plural are given one. */
const COUNTED =
  /^(bag|piece|brick|block|tile|tonne|ton|roll|sheet|bundle|set|pair|load|litre|metre|unit|bucket|packet|pack|drum|tin|can)$/i;
const plural = (unit: string) =>
  unit === 'box' ? 'boxes' : COUNTED.test(unit) ? `${unit}s` : unit;

interface EnquiryListItemProps {
  item: EnquiryItem;
  /** Null: no longer listed. Undefined: still being read. */
  product: ListedProduct | null | undefined;
  /** What is typed in the box while it is not a quantity. */
  draft: string | undefined;
  /** Null until the buyer has said where the materials are wanted. */
  pincode: string | null;
  onQuantity: (quantity: number | null) => void;
  onDraft: (text: string) => void;
  onRemove: () => void;
}

export function EnquiryListItem({
  item,
  product,
  draft,
  pincode,
  onQuantity,
  onDraft,
  onRemove,
}: EnquiryListItemProps) {
  const name = product?.name ?? item.skuCode;
  const remove = (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${name} from your list`}
      className="-ml-2 min-h-11 rounded-lg px-2 text-xs font-bold text-slate-700 underline cursor-pointer"
    >
      Remove
    </button>
  );

  if (product === undefined) return <Skeleton variant="rectangular" className="h-36 rounded-2xl" />;
  if (product === null) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-sm font-bold text-slate-700">
          {item.skuCode}: no longer listed. It will not be sent.
        </p>
        {remove}
      </div>
    );
  }

  const inputId = quantityBoxId(item.skuCode);
  const text = draft ?? (item.quantity === null ? '' : String(item.quantity));
  const step =
    'h-11 w-11 shrink-0 rounded-lg border border-slate-300 bg-white text-lg font-bold text-slate-900 cursor-pointer aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

  const type = (next: string) => {
    if (next === '') onQuantity(null);
    else if (/^\d+$/.test(next) && isQuantity(Number(next))) onQuantity(Number(next));
    else onDraft(next);
  };

  return (
    <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <ProductPicture
        src={product.imageUrl ? photoAt(product.imageUrl, 480) : null}
        category={product.category}
        subcategory={product.subcategory}
        className="h-16 w-16 shrink-0 rounded-lg object-cover"
        artClassName="h-16 w-16 shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <Link
            to={`/materials/${encodeURIComponent(item.skuCode)}`}
            className="-my-3 inline-block py-3 text-sm font-black text-slate-900"
          >
            {product.name}
          </Link>
          {pincode !== null && (
            <p className="text-xs font-semibold text-slate-600">
              {product.shopCount === 0
                ? `No shop near ${pincode} sells this yet`
                : `${product.priceRange ? `${formatINRRange(product.priceRange)} per ${product.unit} · ` : ''}${product.shopCount} ${product.shopCount === 1 ? 'shop' : 'shops'} near you`}
            </p>
          )}
        </div>
        <label htmlFor={inputId} className="block text-xs font-bold text-slate-900">
          How many {plural(product.unit)} of {product.name}?{' '}
          <span className="font-semibold text-slate-600">Optional</span>
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={`One fewer of ${product.name}`}
            // Not `disabled`, which would drop the focus of whoever just pressed it.
            aria-disabled={text === ''}
            onClick={() => {
              if (text === '') return;
              onQuantity(item.quantity === null || item.quantity <= 1 ? null : item.quantity - 1);
            }}
            className={step}
          >
            −
          </button>
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            value={text}
            onChange={(event) => type(event.target.value)}
            aria-invalid={draft === undefined ? undefined : true}
            aria-describedby={draft === undefined ? undefined : `${inputId}-error`}
            className="h-11 w-24 min-w-0 rounded-lg border border-slate-300 px-3 text-center text-sm text-slate-900 aria-[invalid=true]:border-error"
          />
          <button
            type="button"
            aria-label={`One more of ${product.name}`}
            onClick={() => onQuantity(Math.min(QUANTITY_MAX, (item.quantity ?? 0) + 1))}
            className={step}
          >
            +
          </button>
        </div>
        {draft !== undefined && (
          <p id={`${inputId}-error`} role="alert" className="text-xs font-bold text-error">
            Enter a whole number from 1 to {QUANTITY_MAX.toLocaleString('en-IN')}, or leave it
            empty.
          </p>
        )}
        {remove}
      </div>
    </div>
  );
}
