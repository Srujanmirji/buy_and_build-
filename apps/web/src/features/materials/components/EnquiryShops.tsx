import { useId, useState } from 'react';
import type { ListShop } from '../enquiry-list';
import { MAX_ENQUIRY_SELLERS } from './EnquireDialog';

const FIRST_SHOWN = 8;

interface EnquiryShopsProps {
  /** In the order on screen. */
  shops: ListShop[];
  picked: string[];
  /** How many listed products there are to sell. */
  itemCount: number;
  onToggle: (shopId: string) => void;
}

/** The shops that sell something listed, up to five of them ticked. */
export function EnquiryShops({ shops, picked, itemCount, onToggle }: EnquiryShopsProps) {
  const fullId = useId();
  const [isAll, setIsAll] = useState(false);
  const isFull = picked.length >= MAX_ENQUIRY_SELLERS;
  // A ticked shop is never out of sight: it gets the buyer's number.
  const shown = isAll
    ? shops
    : shops.filter((shop, index) => index < FIRST_SHOWN || picked.includes(shop.id));

  return (
    <fieldset className="space-y-2" aria-describedby={isFull ? fullId : undefined}>
      <legend className="text-sm font-black text-slate-900">
        Shops that sell things on your list{' '}
        <span className="font-semibold text-slate-600">(pick up to {MAX_ENQUIRY_SELLERS})</span>
      </legend>
      <ul className="space-y-2">
        {shown.map((shop) => {
          const isPicked = picked.includes(shop.id);
          const outOfStock = shop.codes.length - shop.inStock;
          return (
            <li key={shop.id}>
              <label
                className={`flex min-h-11 items-start gap-3 rounded-xl border px-3 py-2 ${
                  isPicked ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
                } ${isFull && !isPicked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  checked={isPicked}
                  disabled={isFull && !isPicked}
                  onChange={() => onToggle(shop.id)}
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{shop.name}</span>
                  <span className="block text-xs font-semibold text-slate-600">
                    Sells {shop.codes.length} of your {itemCount}{' '}
                    {itemCount === 1 ? 'item' : 'items'}.
                    {outOfStock > 0 &&
                      ` ${outOfStock} ${outOfStock === 1 ? 'is' : 'are'} out of stock now.`}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {shops.length > shown.length && (
        <button
          type="button"
          onClick={() => setIsAll(true)}
          className="min-h-11 rounded-lg px-2 text-sm font-bold text-primary underline cursor-pointer"
        >
          Show all {shops.length} shops
        </button>
      )}
      {isFull && (
        <p id={fullId} className="text-xs font-semibold text-slate-600">
          {MAX_ENQUIRY_SELLERS} picked. Untick one to pick another.
        </p>
      )}
    </fieldset>
  );
}
