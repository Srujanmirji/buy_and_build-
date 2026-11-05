import sharp from 'sharp';

import { BadRequestError } from '../http/app-error.js';

/**
 * The widths a photo is kept at besides its original.
 *
 * 480 covers a search card at twice its pixels; 1600 covers the gallery on a
 * laptop. A phone photo is 2-4MB; these come out around 30KB and 200KB.
 */
export const PHOTO_WIDTHS = [480, 1600] as const;
export type PhotoWidth = (typeof PHOTO_WIDTHS)[number];

export function isPhotoWidth(value: number): value is PhotoWidth {
  return (PHOTO_WIDTHS as readonly number[]).includes(value);
}

/** Good enough that nobody can tell on a phone, a fraction of the size. */
const WEBP_QUALITY = 78;

/**
 * Smaller WebP copies of a photo, one per width in PHOTO_WIDTHS.
 *
 * Never enlarged: a photo narrower than a width is kept at its own size. The
 * EXIF orientation is applied to the pixels before resizing, because the
 * copies, like everything sharp writes by default, carry no metadata at all —
 * GPS included.
 *
 * A file sharp cannot decode is refused: it would be served to buyers as a
 * broken image.
 */
export async function makePhotoSizes(bytes: Buffer): Promise<{ width: PhotoWidth; bytes: Buffer }[]> {
  try {
    return await Promise.all(
      PHOTO_WIDTHS.map(async (width) => ({
        width,
        bytes: await sharp(bytes)
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY })
          .toBuffer(),
      })),
    );
  } catch {
    throw new BadRequestError('PHOTO_UNREADABLE', 'That photo could not be read. Try another file.');
  }
}
