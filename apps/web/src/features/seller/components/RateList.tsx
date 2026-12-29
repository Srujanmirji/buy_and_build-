import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { GstHint } from './GstHint';
import { displayName, fieldId } from '../listed-products';
import type { ListedProduct } from '../types';

interface RateListProps {
  products: ListedProduct[];
  onChange: (products: ListedProduct[]) => void;
}

/**
 * The seller's rate list: his price, stock and dispatch time for each product,
 * one under another, the way a shop writes it. Everything else about a product
 * is already set.
 */
export function RateList({ products, onChange }: RateListProps) {
  const [everyDispatch, setEveryDispatch] = useState('');
  const set = (skuId: string, change: Partial<ListedProduct>) =>
    onChange(products.map((product) => (product.skuId === skuId ? { ...product, ...change } : product)));
  const digits = (text: string) => text.replace(/\D/g, '');

  return (
    <div className="space-y-3" data-testid="rate-list">
      {products.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm font-bold text-slate-800">
          <span>Dispatch time for all</span>
          <span className="w-16">
            <Input
              value={everyDispatch}
              inputMode="numeric"
              placeholder="0"
              aria-label="Days to dispatch every product"
              onChange={(event) => {
                const days = digits(event.target.value).slice(0, 2);
                setEveryDispatch(days);
                onChange(products.map((product) => ({ ...product, dispatchText: days })));
              }}
            />
          </span>
          <span className="font-medium text-slate-600">days. 0 is the same day.</span>
        </label>
      )}

      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
        {products.map((product) => (
          <li key={product.skuId} className="space-y-2 p-3 sm:flex sm:items-center sm:gap-4 sm:space-y-0">
            <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">{displayName(product)}</p>
                <p className="text-xs text-slate-600">{product.brand}</p>
                <GstHint priceText={product.priceText} gstRateBp={product.gstRateBp} />
              </div>
              <button
                type="button"
                onClick={() => onChange(products.filter((each) => each.skuId !== product.skuId))}
                aria-label={`Remove ${displayName(product)}`}
                className="min-h-11 min-w-11 cursor-pointer text-xs font-bold text-rose-700 hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:w-80">
              <label className="text-xs font-bold text-slate-600">
                ₹ per {product.unit}
                <Input
                  id={fieldId(product, 'price')}
                  value={product.priceText}
                  inputMode="decimal"
                  placeholder="Price"
                  aria-label={`Your price for ${displayName(product)}, per ${product.unit}, without GST`}
                  onChange={(event) => set(product.skuId, { priceText: event.target.value.replace(/[^\d.,]/g, '') })}
                />
              </label>
              <label className="text-xs font-bold text-slate-600">
                Stock
                <Input
                  value={product.stockText ?? ''}
                  inputMode="numeric"
                  placeholder="In stock"
                  aria-label={`Stock of ${displayName(product)}, in ${product.unit}`}
                  onChange={(event) => set(product.skuId, { stockText: digits(event.target.value) })}
                />
              </label>
              <label className="text-xs font-bold text-slate-600">
                Days
                <Input
                  id={fieldId(product, 'dispatch')}
                  value={product.dispatchText ?? ''}
                  inputMode="numeric"
                  placeholder="–"
                  aria-label={`Days to dispatch ${displayName(product)}`}
                  onChange={(event) => set(product.skuId, { dispatchText: digits(event.target.value).slice(0, 2) })}
                />
              </label>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-600">
        Type prices without GST. Shops often quote with GST, so take it off first; we add it for the buyer. Leave stock
        blank if you don&apos;t count it, and type 0 when you have none.
      </p>
    </div>
  );
}
