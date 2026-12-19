import { BadRequestError } from '../../platform/http/app-error.js';

/**
 * Product photos our team uploads, kept in our own storage.
 *
 * A product stores the photo's address, and the address names the file
 * (`products/<id>.webp`), so there is no table in between and one photo can
 * belong to many products: ten sizes of one wire need one picture.
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PHOTO_URL = new RegExp(`^/v1/catalogue/photos/${UUID}$`);
const PHOTO_ID = new RegExp(`^${UUID}$`);
const PHOTO_KEY = new RegExp(`^products/(${UUID})\\.webp$`);

/** The main photo and eight more, as the gallery allows. */
export const MAX_PHOTO_POSITION = 9;
/** One photo for a whole range of sizes, without letting a typo name everything. */
export const MAX_PHOTO_PRODUCTS = 50;

/** An address of a photo in our own storage: the only path a product may hold. */
export function isProductPhotoUrl(url: string): boolean {
  return PHOTO_URL.test(url);
}

export function productPhotoUrl(storageKey: string): string {
  const id = PHOTO_KEY.exec(storageKey)?.[1];
  if (id === undefined) throw new Error('not a product photo key');
  return `/v1/catalogue/photos/${id}`;
}

/** Null for anything that is not a photo id, so a bad address is a missing photo. */
export function productPhotoKey(photoId: string): string | null {
  return PHOTO_ID.test(photoId) ? `products/${photoId}.webp` : null;
}

/** Which products a photo is for, and where in the gallery: 1 is the main photo. */
export function parsePhotoTarget(query: Record<string, unknown>): { skuCodes: string[]; position: number } {
  const raw = typeof query.codes === 'string' ? query.codes : '';
  const skuCodes = [...new Set(raw.split(',').map((code) => code.trim().toLowerCase()).filter((code) => code !== ''))];
  if (skuCodes.length === 0 || skuCodes.length > MAX_PHOTO_PRODUCTS) {
    throw new BadRequestError('INVALID_PRODUCT_CODES', `Name 1 to ${MAX_PHOTO_PRODUCTS} products by their codes.`);
  }
  const position = query.position === undefined ? 1 : Number(query.position);
  if (!Number.isInteger(position) || position < 1 || position > MAX_PHOTO_POSITION) {
    throw new BadRequestError('INVALID_POSITION', `A photo's position is 1 (the main photo) to ${MAX_PHOTO_POSITION}.`);
  }
  return { skuCodes, position };
}
