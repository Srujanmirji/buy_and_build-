import type { ProductOptions, StockingSellerList } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { inSizeOrder } from '@buybuild/utils/size-order';
import { manyOf, unbroken } from './productWords.ts';

/**
 * The product page's seller list, apart from the screen so it can be tested
 * without a device: the same rules as the website's (ProductEnquiryPanel).
 * Each seller's price is before GST; the screen adds the product's rate.
 */
export type StockingSeller = StockingSellerList['items'][number];
export type SellerSort = 'price_asc' | 'price_desc' | 'dispatch';

export const SELLER_SORTS: readonly { value: SellerSort; label: string }[] = [
  { value: 'price_asc', label: 'Lowest price' },
  { value: 'price_desc', label: 'Highest price' },
  { value: 'dispatch', label: 'Fastest dispatch' },
];

const BASIS_POINTS = 10_000;

/** A price with its GST, rounded to the paisa, as an order line bills it. */
export function withGstPaise(paise: number, gstRateBp: number): number {
  return paise + Math.round((paise * gstRateBp) / BASIS_POINTS);
}

/**
 * In stock always before out of stock: a cheap seller who has none is no use
 * at the top. Then by the sort asked for, an unknown price or dispatch last,
 * and by name so the order never shuffles.
 */
export function sortSellers(
  sellers: readonly StockingSeller[],
  sort: SellerSort,
): StockingSeller[] {
  const last = Number.MAX_SAFE_INTEGER;
  const key = (seller: StockingSeller) => {
    if (sort === 'dispatch') return seller.dispatchDays ?? last;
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

/** The seller picked, or the cheapest in stock, or failing that the cheapest. */
export function pickedSeller(
  sellers: readonly StockingSeller[],
  pickedId: string | null,
): StockingSeller | null {
  const cheapest = sortSellers(sellers, 'price_asc');
  return (
    sellers.find((seller) => seller.id === pickedId) ??
    cheapest.find((seller) => seller.inStock) ??
    cheapest[0] ??
    null
  );
}

/** "1,000 bags in stock", "In stock", "Out of stock now". */
export function stockText(seller: StockingSeller, unit: string): string {
  if (!seller.inStock) return 'Out of stock now';
  const count = seller.stockQty ?? 0;
  if (count > 0)
    return unbroken(
      `${count.toLocaleString('en-IN')} ${count === 1 ? unit : manyOf(unit)} in stock`,
    );
  return 'In stock';
}

/** "Dispatch same day", "Dispatch in 3 days"; null when the seller has not said. */
export function dispatchText(days: number | null | undefined): string | null {
  if (days == null) return null;
  if (days === 0) return 'Dispatch same day';
  return `Dispatch in ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** "12 mm" is 12; anything that is not a size in millimetres is null. */
export function millimetres(value: string): number | null {
  const found = /^(\d+(?:\.\d+)?) ?mm$/i.exec(value.trim());
  return found ? Number(found[1]) : null;
}

/** Whether every value is a size in millimetres, drawn as a dot each. */
export const areSizes = (values: readonly string[]): boolean =>
  values.length > 1 && values.every((value) => millimetres(value) !== null);

/** The gap between size tiles, and the narrowest one: three to a row on every phone. */
export const SIZE_GAP = 10;
export const SIZE_MIN = 84;

/** Size tiles all of one width: one row where they fit, or rows split evenly (3 and 3). */
export function sizeColumns(rowWidth: number, count: number): { columns: number; width: number } {
  const fit = Math.max(1, Math.floor((rowWidth + SIZE_GAP) / (SIZE_MIN + SIZE_GAP)));
  const columns = Math.ceil(count / Math.ceil(count / fit));
  // Rounded down, so a fraction of a point cannot push the last tile onto the next row.
  return { columns, width: Math.floor((rowWidth - SIZE_GAP * (columns - 1)) / columns) };
}

type Group = NonNullable<ProductOptions['group']>;

/** Each option name's values: sizes smallest first, anything else as the server sorted it. */
export function optionChoices(group: Group): { name: string; values: string[] }[] {
  return group.optionNames
    .map((name) => ({
      name,
      values: inSizeOrder(
        [...new Set(group.options.map((option) => option.values[name] ?? ''))].filter(Boolean),
      ),
    }))
    .filter(({ values }) => values.length > 0);
}

const exactOption = (group: Group, values: Record<string, string>) =>
  group.options.find((option) => group.optionNames.every((each) => option.values[each] === values[each]));

/** Whether a choice comes with everything already chosen for the other options. */
export const isExactly = (group: Group, chosen: Record<string, string>, name: string, value: string): boolean =>
  exactOption(group, { ...chosen, [name]: value }) !== undefined;

/**
 * The option a choice leads to: the one matching every other value already
 * chosen, or failing that the first with this value. Changing the diameter
 * keeps the grade where that combination exists.
 */
export function optionFor(
  group: Group,
  chosen: Record<string, string>,
  name: string,
  value: string,
): string {
  const match =
    exactOption(group, { ...chosen, [name]: value }) ??
    group.options.find((option) => option.values[name] === value) ??
    group.options[0];
  return match?.skuCode ?? '';
}

/** One seller of a product, ready to be compared with the others. */
export interface SellerCard {
  id: string;
  name: string;
  inStock: boolean;
  /** This seller's price with GST; null when they have not given one. */
  price: string | null;
  stock: string;
  dispatch: string | null;
  /** The lowest price among those who have it, when there is more than one seller to beat. */
  isCheapest: boolean;
}

/** "₹486.40 incl. GST, dispatch same day": the line under a shop's name in the enquiry sheet. */
export function sellerDetail({ inStock, pricePaise, dispatchDays }: StockingSeller, gstRateBp: number): string | undefined {
  if (!inStock) return 'Out of stock now';
  const price = pricePaise == null ? null : `${formatINR(withGstPaise(pricePaise, gstRateBp))} incl. GST`;
  const dispatch = dispatchText(dispatchDays);
  return [price, price && dispatch ? dispatch.replace('D', 'd') : dispatch].filter(Boolean).join(', ') || undefined;
}

export interface SellerPricing {
  unit: string;
  gstRateBp: number;
  sort: SellerSort;
}

export function sellerCards(
  sellers: readonly StockingSeller[],
  { unit, gstRateBp, sort }: SellerPricing,
): SellerCard[] {
  const cheapest =
    sellers.length > 1
      ? sortSellers(sellers, 'price_asc').find(
          (seller) => seller.inStock && seller.pricePaise != null,
        )
      : undefined;
  return sortSellers(sellers, sort).map((seller) => ({
    id: seller.id,
    name: seller.businessName,
    inStock: seller.inStock,
    price: seller.pricePaise != null ? formatINR(withGstPaise(seller.pricePaise, gstRateBp)) : null,
    stock: stockText(seller, unit),
    dispatch: dispatchText(seller.dispatchDays),
    isCheapest: seller.id === cheapest?.id,
  }));
}

export type ProductSellersState =
  | { kind: 'no-pincode' }
  | { kind: 'loading' }
  | { kind: 'error'; error: Error }
  | { kind: 'none' }
  | { kind: 'ready'; cards: SellerCard[] };

/** A refresh that fails keeps the sellers already shown: "could not load" is only for having none. */
export function productSellersState(
  pincode: string | null,
  { data, error }: { data: StockingSellerList | undefined; error: Error | null },
  pricing: SellerPricing,
): ProductSellersState {
  if (pincode === null) return { kind: 'no-pincode' };
  if (!data) return error ? { kind: 'error', error } : { kind: 'loading' };
  if (data.items.length === 0) return { kind: 'none' };
  return { kind: 'ready', cards: sellerCards(data.items, pricing) };
}
