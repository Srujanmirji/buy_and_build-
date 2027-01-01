import type { MyMaterialEnquiry, MyMaterialEnquiryPage } from '@buybuild/contracts/types';
import { quantityWords } from '../seller/enquiries.ts';

/** The buyer's own material enquiries: what a row says, and how the pages join. */

/** One list from the pages. A send made between two pages pushes rows along, so ids are kept once. */
export function sentEnquiries(pages: readonly MyMaterialEnquiryPage[]): MyMaterialEnquiry[] {
  return [...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()];
}

export const nextSentPage = ({ page, limit, total }: MyMaterialEnquiryPage) =>
  page * limit < total ? page + 1 : undefined;

/**
 * The sends that are all here. Pages count products, so the last send of a page
 * may go on into the next. A page that is one send holds all of it: no send is longer.
 */
export const wholeSends = <Send>(sends: Send[], hasMore: boolean): Send[] =>
  hasMore && sends.length > 1 ? sends.slice(0, -1) : sends;

export const enquiryName = (enquiry: MyMaterialEnquiry) => enquiry.productName ?? 'General enquiry';

/** "500 kg for 580021", or "For 580021" when no quantity was named. */
export function askedLine({ quantity, unit, pincode }: MyMaterialEnquiry): string {
  const amount = quantityWords(quantity, unit);
  return amount === null ? `For ${pincode}` : `${amount} for ${pincode}`;
}

/**
 * One send of several products: every shop once, and under a product the names
 * of its shops only when they are not all of them.
 */
export function sendSummary(rows: readonly MyMaterialEnquiry[]) {
  const shops = [...new Map(rows.flatMap((row) => row.sellers).map((shop) => [shop.sellerId, shop])).values()];
  const products = rows.map((row) => ({
    id: row.id,
    skuCode: row.skuCode,
    name: enquiryName(row),
    amount: quantityWords(row.quantity, row.unit),
    onlyShops: row.sellers.length < shops.length ? row.sellers.map((shop) => shop.businessName).join(', ') : null,
  }));
  return { shops, products };
}

export const sentToWords = (shops: number) => `Sent to ${shops} ${shops === 1 ? 'shop' : 'shops'}`;

/**
 * The row carries no category, so cement is known by its bag and its name. Its
 * catalogue photo is a maker's bag, and the app ships no company's brand.
 */
export const isBaggedCement = ({ unit, productName }: MyMaterialEnquiry) =>
  /\bbag\b/i.test(unit ?? '') && /\b(cement|opc|ppc|psc)\b/i.test(productName ?? '');
