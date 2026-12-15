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
  offers: { skuId: string; pricePaise: number }[];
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

  if (!Array.isArray(source.offers) || source.offers.length === 0) {
    throw new BadRequestError('NO_PRODUCTS', 'Choose at least one product you sell, with your price.');
  }
  const bySku = new Map<string, number>();
  for (const entry of source.offers) {
    const offer = (entry ?? {}) as Record<string, unknown>;
    const skuId = typeof offer.skuId === 'string' ? offer.skuId : '';
    if (!UUID.test(skuId)) {
      throw new BadRequestError('SKU_NOT_FOUND', 'One of those products is not in the catalogue.');
    }
    const price = offer.pricePaise;
    if (typeof price !== 'number' || !Number.isInteger(price) || price <= 0) {
      throw new BadRequestError('INVALID_PRICE', 'Every product needs a price above nil.');
    }
    bySku.set(skuId, price);
  }
  if (bySku.size > MAX_OFFERS) {
    throw new BadRequestError('TOO_MANY_PRODUCTS', 'That is more than 500 products at once.');
  }

  return {
    pincodes,
    offers: [...bySku].map(([skuId, pricePaise]) => ({ skuId, pricePaise })),
  };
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
      return typeof offer.skuId === 'string' &&
        typeof offer.pricePaise === 'number' &&
        Number.isInteger(offer.pricePaise) &&
        offer.pricePaise > 0
        ? [{ skuId: offer.skuId, pricePaise: offer.pricePaise }]
        : [];
    }),
  };
}
