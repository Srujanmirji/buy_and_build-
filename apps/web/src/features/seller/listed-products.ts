import type { ListedOffer, SellerProduct } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import type { ListedProduct } from './types';

/** "8 mm / Fe 550D" for an option of a product with options; empty for any other. */
const optionValuesText = (product: SellerProduct) =>
  (product.optionNames ?? []).map((name) => product.optionValues?.[name] ?? '?').join(' / ');

/** A catalogue product as a seller's own line, with whatever he already charges filled in. */
export function toListed(product: SellerProduct): ListedProduct {
  const isOption = Boolean(product.groupName) && (product.optionNames ?? []).length > 0;
  const typed = (value: number | null | undefined) => (value == null ? '' : String(value));
  return {
    skuId: product.id,
    name: product.name,
    brand: product.brand,
    unit: product.unit,
    category: product.category,
    gstRateBp: product.gstRateBp,
    priceText: product.myPricePaise == null ? '' : String(product.myPricePaise / 100),
    stockText: typed(product.myStockQty),
    dispatchText: typed(product.myDispatchDays),
    ...(isOption ? { optionLabel: `${product.groupName} · ${optionValuesText(product)}` } : {}),
  };
}

export const displayName = (product: ListedProduct) => product.optionLabel ?? product.name;

export const fieldId = (product: ListedProduct, field: 'price' | 'dispatch') => `listed-${field}-${product.skuId}`;

/** What is wrong with the first line that cannot be saved as typed, and the box to fix. */
export function problemIn(products: ListedProduct[]): { message: string; fieldId: string } | null {
  for (const product of products) {
    if (product.priceText.trim() !== '' && parseRupeesToPaise(product.priceText) === null) {
      return {
        message: `Enter your price for ${displayName(product)} in rupees, like 365 or 365.50.`,
        fieldId: fieldId(product, 'price'),
      };
    }
    if (Number(product.dispatchText || 0) > 60) {
      return { message: `Dispatch time for ${displayName(product)} is 0 to 60 days.`, fieldId: fieldId(product, 'dispatch') };
    }
  }
  return null;
}

/** As the API takes them: ids and whole numbers. A blank price is sent as none yet. */
export function toOffers(products: ListedProduct[]): ListedOffer[] {
  const whole = (text: string | undefined) => (text?.trim() ? Number(text.trim()) : null);
  return products.map((product) => ({
    skuId: product.skuId,
    pricePaise: parseRupeesToPaise(product.priceText),
    stockQty: whole(product.stockText),
    dispatchDays: whole(product.dispatchText),
  }));
}
