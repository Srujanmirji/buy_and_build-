import type { MyMaterialEnquiry, MyMaterialEnquiryPage } from '@buybuild/contracts/types';
import { quantityWords } from '../seller/enquiries.ts';
import { groupIndian } from '../ui/numberText.ts';
import { manyOf } from './productWords.ts';

/** The buyer's own material enquiries: what a row says, and how the pages join. */

/** One list from the pages. A send made between two pages pushes rows along, so ids are kept once. */
export function sentEnquiries(pages: readonly MyMaterialEnquiryPage[]): MyMaterialEnquiry[] {
  return [...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()];
}

export const nextSentPage = ({ page, limit, total }: MyMaterialEnquiryPage) =>
  page * limit < total ? page + 1 : undefined;

export const enquiryName = (enquiry: MyMaterialEnquiry) => enquiry.productName ?? 'General enquiry';

/** "500 kg for 580021", or "For 580021" when no quantity was named. */
export function askedLine({ quantity, unit, pincode }: MyMaterialEnquiry): string {
  const amount = quantityWords(quantity, unit);
  return amount === null ? `For ${pincode}` : `${amount} for ${pincode}`;
}

/** The newest card draws the count large, with its unit and pincode under it. */
export function featureAmount({ quantity, unit, pincode }: MyMaterialEnquiry) {
  if (quantity === null) return { count: null, line: `For ${pincode}` };
  const units = unit === null ? null : quantity === 1 ? unit : manyOf(unit);
  return {
    count: groupIndian(String(quantity)),
    line: units === null ? `For ${pincode}` : `${units} for ${pincode}`,
  };
}

export const sentToWords = (shops: number) => `Sent to ${shops} ${shops === 1 ? 'shop' : 'shops'}`;

/**
 * The row carries no category, so cement is known by its bag and its name. Its
 * catalogue photo is a maker's bag, and the app ships no company's brand.
 */
export const isBaggedCement = ({ unit, productName }: MyMaterialEnquiry) =>
  /\bbag\b/i.test(unit ?? '') && /\b(cement|opc|ppc|psc)\b/i.test(productName ?? '');
