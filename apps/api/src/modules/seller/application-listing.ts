import { BadRequestError } from '../../platform/http/app-error.js';

/**
 * What a materials applicant will sell, and where: chosen in the wizard,
 * kept with the application, and put live in the transaction that approves it
 * (seller.repository.ts, `review`). Without it an approved seller had nothing
 * listed, appeared nowhere, and got no enquiries until he found the dashboard.
 *
 * Products come from the catalogue only, by id. A seller never adds his own:
 * that is how the same bag of cement ends up listed forty ways.
 */
export interface ApplicationListing {
  pincodes: string[];
  offers: ListedOffer[];
}

/** One product a seller sells: price before GST, and stock and dispatch time if given. */
export interface ListedOffer {
  skuId: string;
  /** Null when chosen but not priced yet: kept, and hidden from buyers until it is. */
  pricePaise: number | null;
  /** Null when the seller does not count units. */
  stockQty: number | null;
  /** Days to send it out, 0 the same day; null when not said. */
  dispatchDays: number | null;
}

/** A whole number in range, null when absent, or undefined when it is something else. */
function optionalWhole(value: unknown, max: number): number | null | undefined {
  if (value === undefined || value === null) return null;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : undefined;
}

/** The same cap as the dashboard's pincode list; and one for products to match. */
const MAX_PINCODES = 500;
const MAX_OFFERS = 500;
const PINCODE = /^[1-9][0-9]{5}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Checks the listing's shape. Whether each product exists is the caller's to
 * ask, in one query for all of them.
 *
 * A pincode sent twice is folded, as the dashboard does; a product priced
 * twice keeps the last price, the one the applicant typed most recently.
 */
export function parseListing(raw: unknown): ApplicationListing {
  if (raw === null || typeof raw !== 'object') {
    throw new BadRequestError(
      'LISTING_REQUIRED',
      'Add the pincodes you deliver to and the products you sell.',
    );
  }
  const source = raw as Record<string, unknown>;

  if (!Array.isArray(source.pincodes) || source.pincodes.length === 0) {
    throw new BadRequestError('NO_PINCODES', 'Add at least one pincode you deliver to.');
  }
  const pincodes = [...new Set(source.pincodes.map((value) => String(value).trim()))];
  for (const pincode of pincodes) {
    if (!PINCODE.test(pincode)) {
      throw new BadRequestError('INVALID_PINCODE', `${pincode} is not a pincode.`);
    }
  }
  if (pincodes.length > MAX_PINCODES) {
    throw new BadRequestError(
      'TOO_MANY_PINCODES',
      'That is more than 500 pincodes. Tell us the areas you actually deliver to.',
    );
  }

  return { pincodes, offers: parseOffers(source.offers) };
}

/** The products and prices alone: a new applicant's, or a seller changing his shop. */
export function parseOffers(raw: unknown): ListedOffer[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BadRequestError('NO_PRODUCTS', 'Choose at least one product you sell.');
  }
  const bySku = new Map<string, ListedOffer>();
  for (const entry of raw) {
    const offer = (entry ?? {}) as Record<string, unknown>;
    const skuId = typeof offer.skuId === 'string' ? offer.skuId : '';
    if (!UUID.test(skuId)) {
      throw new BadRequestError('SKU_NOT_FOUND', 'One of those products is not in the catalogue.');
    }
    const price = offer.pricePaise ?? null;
    if (price !== null && (typeof price !== 'number' || !Number.isInteger(price) || price <= 0)) {
      throw new BadRequestError('INVALID_PRICE', 'A price is above nil, or left out until you know it.');
    }
    const stockQty = optionalWhole(offer.stockQty, 100_000_000);
    if (stockQty === undefined) {
      throw new BadRequestError('INVALID_STOCK', 'Stock is a whole number of units, or leave it blank.');
    }
    const dispatchDays = optionalWhole(offer.dispatchDays, 60);
    if (dispatchDays === undefined) {
      throw new BadRequestError('INVALID_DISPATCH_DAYS', 'Dispatch time is 0 to 60 days.');
    }
    bySku.set(skuId, { skuId, pricePaise: price, stockQty, dispatchDays });
  }
  if (bySku.size > MAX_OFFERS) {
    throw new BadRequestError('TOO_MANY_PRODUCTS', 'That is more than 500 products at once.');
  }

  return [...bySku.values()];
}

/**
 * The listing an application holds, if it holds one.
 *
 * Read from the application's stored answers, which were checked when it was
 * sent; read defensively all the same, because a row written before this
 * existed has none, and nothing about jsonb promises a shape.
 */
export function storedListing(wizardData: unknown): ApplicationListing | null {
  const listing = (wizardData as { listing?: unknown } | null)?.listing;
  if (listing === null || typeof listing !== 'object') return null;

  const { pincodes, offers } = listing as Record<string, unknown>;
  if (!Array.isArray(pincodes) || !Array.isArray(offers)) return null;

  return {
    pincodes: pincodes.filter((pincode): pincode is string => typeof pincode === 'string' && PINCODE.test(pincode)),
    offers: offers.flatMap((entry) => {
      const offer = (entry ?? {}) as Record<string, unknown>;
      const price = offer.pricePaise ?? null;
      return typeof offer.skuId === 'string' &&
        (price === null || (typeof price === 'number' && Number.isInteger(price) && price > 0))
        ? [
            {
              skuId: offer.skuId,
              pricePaise: price,
              // Applications sent before these existed have neither.
              stockQty: optionalWhole(offer.stockQty, 100_000_000) ?? null,
              dispatchDays: optionalWhole(offer.dispatchDays, 60) ?? null,
            },
          ]
        : [];
    }),
  };
}
