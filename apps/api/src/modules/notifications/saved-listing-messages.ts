import { fit, type NotificationInput } from './notifications.service.js';

/** What a saver is told about a listing: public facts only, never a number or an address. */
export interface SavedListingNotice {
  userId: string;
  listingCode: string;
  title: string;
  purpose: string;
}

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inRupees = (paise: number) => `₹${rupees.format(Math.round(paise / 100))}`;
const link = (notice: SavedListingNotice) => `/properties/${notice.listingCode}`;

/** A listing the buyer saved was marked sold or rented. */
export function savedListingUnavailable(notice: SavedListingNotice): NotificationInput {
  const word = notice.purpose === 'sale' ? 'sold' : 'rented';
  return {
    userId: notice.userId,
    kind: 'saved_listing_unavailable',
    title: `A property you saved was ${word}`,
    body: `“${fit(notice.title, 120)}” is no longer available. Open it to find similar properties.`,
    link: link(notice),
  };
}

/** A saved listing's price (sale price, or monthly rent) went down. */
export function savedListingPriceDrop(
  notice: SavedListingNotice & { fromPaise: number; toPaise: number },
): NotificationInput {
  const per = notice.purpose === 'sale' ? '' : ' a month';
  return {
    userId: notice.userId,
    kind: 'saved_listing_price_drop',
    title: 'The price dropped on a property you saved',
    body: `“${fit(notice.title, 90)}” is now ${inRupees(notice.toPaise)}${per}, down from ${inRupees(notice.fromPaise)}.`,
    link: link(notice),
  };
}
