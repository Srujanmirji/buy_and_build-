import type { PriceRange } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import type { GroupedProduct, ShelfCard } from '../catalogue/grouping.ts';
import { productCount } from '../catalogue/materialFilters.ts';

/** Units said as words take an s; kg, mt and sq ft stay as the catalogue writes them. */
const COUNTED = new Set([
  'bag',
  'piece',
  'roll',
  'sheet',
  'bucket',
  'can',
  'bundle',
  'packet',
  'pack',
  'tile',
  'brick',
  'block',
  'set',
  'pair',
  'tin',
  'drum',
  'ton',
  'tonne',
]);

/** "in bags", "in kg". */
export function manyOf(unit: string): string {
  if (unit === 'box') return 'boxes';
  return COUNTED.has(unit) ? `${unit}s` : unit;
}

/** "a bag", "a kg". */
export function oneOf(unit: string): string {
  return `${/^[aeio]/i.test(unit) ? 'an' : 'a'} ${unit}`;
}

/** "50 kg bag" for the screen: a number never parts from its unit at the end of a line. For drawing only: matching needs the plain space. */
export const unbroken = (words: string): string => words.replace(/(\d) (?=[a-z])/gi, '$1\u00a0');

/** A stored specification for the screen: "Grade: 43 Grade" reads "43 Grade". Wording only. */
export const specWords = (specification: string): string =>
  unbroken(specification.replace(/\b(\w+): (?=[^|,;\n]*\b\1\b)/gi, ''));

/** "50 kg bag", when the specification is only that; otherwise null, never a guess. */
export function packOf(unit: string, specification: string | undefined): string | null {
  const words = (specification ?? '').trim();
  const isPack =
    /^\d[\d.]* ?[a-z]+ /i.test(words) &&
    words.length <= 24 &&
    words.toLowerCase().endsWith(` ${unit.toLowerCase()}`);
  return isPack ? words : null;
}

/** "₹425 to ₹470", or one figure when the ends are the same. */
export function priceSpan({ lowPaise, highPaise }: PriceRange): string {
  return lowPaise === highPaise
    ? formatINR(lowPaise)
    : `${formatINR(lowPaise)} to ${formatINR(highPaise)}`;
}

/** What Share sends: the product's page on the website, or its name when no website is set. */
export function productShareMessage(name: string, skuCode: string, siteUrl: string): string {
  return siteUrl
    ? `${name}\n${siteUrl.replace(/\/+$/, '')}/materials/${skuCode}`
    : `${name} on Buy N Build`;
}

/** The same for a shop. */
export function shopShareMessage(name: string, sellerId: string, siteUrl: string): string {
  return siteUrl
    ? `${name}\n${siteUrl.replace(/\/+$/, '')}/materials/sellers/${sellerId}`
    : `${name} on Buy N Build`;
}

/** A tile's price and what it is for. No range means nobody here sells it, so no figure. */
export function priceWords(
  range: PriceRange | null | undefined,
  unit: string,
  pack: string | null = null,
): { price: string; caption?: string } {
  return range
    ? { price: priceSpan(range), caption: `per ${unbroken(pack ?? unit)}, incl. GST` }
    : { price: 'Price on request' };
}

/** The same for a product on the shelf. One size's pack must not speak for a range across sizes. */
export function cardPrice({ group, priceRange, moreOptions }: ShelfCard): {
  price: string;
  caption?: string;
} {
  const { unit, specification } = group.product;
  return priceWords(priceRange, unit, moreOptions > 0 ? null : packOf(unit, specification));
}

/** "3 sellers near you". Our own price has no seller, so it claims none. */
export function sellersNote({
  offerCount,
  sellerCount,
  isUnavailable,
}: GroupedProduct): string | undefined {
  if (offerCount === 0) return 'No shop near you yet';
  if (sellerCount === 0) return isUnavailable ? 'Out of stock' : undefined;
  if (isUnavailable) return 'Out of stock near you';
  return `${sellerCount} ${sellerCount === 1 ? 'shop' : 'shops'} near you`;
}

/** What the Enquire button says aloud: the shop by its name when there is only one. */
export function enquireLabel(shopCount: number, onlyShop?: string): string {
  if (shopCount > 1) return 'Enquire with all shops';
  return onlyShop ? `Enquire with ${onlyShop}` : 'Enquire with 1 shop';
}

/**
 * The product that opens the Materials home: one with a photo and a price,
 * from a real seller where there is one, and not cement, which has its own
 * section right below. Without a pincode most products have no price yet, so
 * one with only a photo still opens the page.
 */
export function heroCard(
  cards: readonly ShelfCard[],
  hasPhoto: (card: ShelfCard) => boolean,
): ShelfCard | null {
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

/** A shop's products as drawn: the first across the whole width, then two to a row. */
export function shopRows<T>(items: readonly T[]): T[][] {
  const pairs = Array.from({ length: Math.ceil(Math.max(0, items.length - 1) / 2) }, (_, row) =>
    items.slice(row * 2 + 1, row * 2 + 3),
  );
  return items.length > 0 ? [items.slice(0, 1), ...pairs] : [];
}

/** "4 products for 580020", under a shop's name. */
export function shopCount(total: number, pincode: string): string {
  if (total === 0) return `No products for ${pincode} yet`;
  return `${productCount(total)} for ${pincode}`;
}
