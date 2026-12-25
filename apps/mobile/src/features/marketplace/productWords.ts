import type { PriceRange } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import type { GroupedProduct, ShelfCard } from '../catalogue/grouping.ts';

/** Units said as words take an s; kg, mt and sq ft stay as the catalogue writes them. */
const COUNTED = new Set(['bag', 'piece', 'roll', 'sheet', 'bucket', 'can', 'bundle', 'packet', 'pack', 'tile', 'brick', 'block', 'set', 'pair', 'tin', 'drum', 'tonne']);

/** "in bags", "in kg". */
export function manyOf(unit: string): string {
  if (unit === 'box') return 'boxes';
  return COUNTED.has(unit) ? `${unit}s` : unit;
}

/** "a bag", "a kg". */
export function oneOf(unit: string): string {
  return `${/^[aeio]/i.test(unit) ? 'an' : 'a'} ${unit}`;
}

/** "50 kg bag", when the specification is only that; otherwise null, never a guess. */
export function packOf(unit: string, specification: string | undefined): string | null {
  const words = (specification ?? '').trim();
  const isPack = /^\d[\d.]* ?[a-z]+ /i.test(words) && words.length <= 24 && words.toLowerCase().endsWith(` ${unit.toLowerCase()}`);
  return isPack ? words : null;
}

/** "₹425 to ₹470", or one figure when the ends are the same. */
export function priceSpan({ lowPaise, highPaise }: PriceRange): string {
  return lowPaise === highPaise ? formatINR(lowPaise) : `${formatINR(lowPaise)} to ${formatINR(highPaise)}`;
}

/** What Share sends: the product's page on the website, or its name when no website is set. */
export function productShareMessage(name: string, skuCode: string, siteUrl: string): string {
  return siteUrl ? `${name}\n${siteUrl.replace(/\/+$/, '')}/materials/${skuCode}` : `${name} on Buy N Build`;
}

/** A tile's price and what it is for. No range means nobody here sells it, so no figure. */
export function priceWords(range: PriceRange | null | undefined, unit: string, pack: string | null = null): { price: string; caption?: string } {
  return range ? { price: priceSpan(range), caption: `per ${pack ?? unit}, incl. GST` } : { price: 'Price on request' };
}

/** The same for a product on the shelf. One size's pack must not speak for a range across sizes. */
export function cardPrice({ group, priceRange, moreOptions }: ShelfCard): { price: string; caption?: string } {
  const { unit, specification } = group.product;
  return priceWords(priceRange, unit, moreOptions > 0 ? null : packOf(unit, specification));
}

/** "3 sellers near you". Our own price has no seller, so it claims none. */
export function sellersNote({ offerCount, sellerCount, isUnavailable }: GroupedProduct): string | undefined {
  if (offerCount === 0) return 'No seller near you yet';
  if (sellerCount === 0) return isUnavailable ? 'Out of stock' : undefined;
  if (isUnavailable) return 'Out of stock near you';
  return `${sellerCount} ${sellerCount === 1 ? 'seller' : 'sellers'} near you`;
}

/**
 * The product that opens the Materials home: one with a photo and a price,
 * from a real seller where there is one, and not cement, which has its own
 * section right below. Without a pincode most products have no price yet, so
 * one with only a photo still opens the page.
 */
export function heroCard(cards: readonly ShelfCard[], hasPhoto: (card: ShelfCard) => boolean): ShelfCard | null {
  const pictured = cards.filter(hasPhoto);
  const ready = pictured.filter((card) => card.priceRange);
  const hasSeller = (card: ShelfCard) => card.group.sellerCount > 0;
  const isOther = (card: ShelfCard) => card.group.product.category !== 'cement';
  return (
    ready.find((card) => hasSeller(card) && isOther(card)) ??
    ready.find(hasSeller) ??
    ready.find(isOther) ??
    ready[0] ??
    pictured.find(isOther) ??
    pictured[0] ??
    null
  );
}

/** True where a laid-out line ends inside a word: the words need a wider column. */
export function breaksAWord(lines: readonly string[]): boolean {
  return lines.slice(0, -1).some((line) => !/[\s-]$/.test(line));
}

export interface ShopRow<T> {
  kind: 'wide' | 'pair' | 'square';
  items: T[];
}

/** A shop's products in the design's rhythm: one wide, two side by side, one square, and again. */
export function shopRows<T>(items: readonly T[]): ShopRow<T>[] {
  const rows: ShopRow<T>[] = [];
  for (let start = 0; start < items.length; start += 4) {
    rows.push(
      { kind: 'wide', items: items.slice(start, start + 1) },
      { kind: 'pair', items: items.slice(start + 1, start + 3) },
      { kind: 'square', items: items.slice(start + 3, start + 4) },
    );
  }
  return rows.filter((row) => row.items.length > 0);
}

/** "4 products for 580020", under a shop's name. */
export function shopCount(total: number, pincode: string): string {
  return `${total} ${total === 1 ? 'product' : 'products'} for ${pincode}`;
}
