import {
  MAX_RENT_PAISE,
  MAX_SALE_PRICE_PAISE,
  RENT_TOO_HIGH,
  SALE_PRICE_TOO_HIGH,
} from '@buybuild/contracts/listing-rules';

import { BadRequestError } from '../../../platform/http/app-error.js';

/** Refuses a price or rent, of a place or of a PG bed, above what a listing may ask. */
export function assertPriceLimits(listing: {
  salePricePaise?: number | null;
  monthlyRentPaise?: number | null;
  pgRoomOptions?: ReadonlyArray<{ rentPaise: number }> | null;
}): void {
  if ((listing.salePricePaise ?? 0) > MAX_SALE_PRICE_PAISE) {
    throw new BadRequestError('SALE_PRICE_TOO_HIGH', SALE_PRICE_TOO_HIGH);
  }
  const rents = [listing.monthlyRentPaise ?? 0, ...(listing.pgRoomOptions ?? []).map((room) => room.rentPaise)];
  if (rents.some((rent) => rent > MAX_RENT_PAISE)) throw new BadRequestError('RENT_TOO_HIGH', RENT_TOO_HIGH);
}
