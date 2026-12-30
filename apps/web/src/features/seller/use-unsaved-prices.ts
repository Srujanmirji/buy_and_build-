import { useState } from 'react';
import { useLeaveGuard } from '../../shared/components/LeaveGuard';
import type { SellerProduct } from '@buybuild/contracts/types';
import { toListed } from './listed-products';
import type { ListedProduct } from './types';

const BOXES = ['priceText', 'stockText', 'dispatchText'] as const;

/** The boxes that no longer say what is saved, and only those. */
export type Typed = Partial<Pick<ListedProduct, (typeof BOXES)[number]>> & { minimumText?: string };

interface Unsaved {
  /** Kept with it, so a price can be saved from any page of the list. */
  product: SellerProduct;
  typed: Typed;
}

/** What a product's boxes say: what is saved, under what he has typed since. */
export const asTyped = ({ product, typed }: Unsaved): ListedProduct => ({ ...toListed(product), ...typed });

/** The fewest a buyer may order, as saved; one until he says otherwise. */
export const savedMinimum = (product: SellerProduct) => String(product.myMinOrderQty ?? 1);

/** What to keep once the boxes say `now`; the minimum order has its own box, so it is passed beside them. */
export function changedBoxes(product: SellerProduct, now: ListedProduct, { minimumText }: Typed = {}): Typed {
  const saved = toListed(product);
  const changed = BOXES.filter((box) => now[box] !== saved[box]).map((box) => [box, now[box]]);
  return { ...Object.fromEntries(changed), ...(minimumText === undefined || minimumText === savedMinimum(product) ? {} : { minimumText }) };
}

/**
 * What a seller has typed and not saved, across every page and list of his
 * shop. It used to live in the page on screen, so pressing Next with fifty
 * prices typed threw them away. Leaving the shop with some asks first.
 */
export function useUnsavedPrices() {
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, Unsaved>>(new Map());

  const keep = (product: SellerProduct, typed: Typed) =>
    setUnsaved((current) => {
      const next = new Map(current);
      if (Object.keys(typed).length === 0) next.delete(product.id);
      else next.set(product.id, { product, typed });
      return next;
    });
  const forget = (ids: string[]) =>
    setUnsaved((current) => new Map([...current].filter(([id]) => !ids.includes(id))));

  // With no price there is nothing to save yet, so nothing to ask about.
  const count = [...unsaved.values()].filter((each) => asTyped(each).priceText.trim() !== '').length;
  const products = `${count} ${count === 1 ? 'product' : 'products'}`;
  useLeaveGuard(count > 0, `You have not saved what you typed for ${products}. Leave without saving?`);

  return { unsaved, keep, forget };
}

export type UnsavedPrices = ReturnType<typeof useUnsavedPrices>;
