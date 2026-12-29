import sharp from 'sharp';

import { BadRequestError } from '../http/app-error.js';
import { limitAtOnce } from '../runtime/at-once.js';
import { shareOf } from '../runtime/workers.js';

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
 * The most pixels a photo may have: a 48MP phone sensor's 8000x6000 is 48M,
 * which phones bin to 12MP by default. Beyond this a small, highly compressed
 * file can still cost hundreds of MB to decode, here and in a buyer's browser.
 */
export const MAX_PHOTO_PIXELS = 50_000_000;

/** The longest side a photo may have: a panorama, but not a strip built to defeat the pixel limit. */
export const MAX_PHOTO_SIDE = 12_000;

/** Decoding a large photo takes a lot of memory, so few are done at once on a replica. */
const resizes = limitAtOnce(shareOf(2), shareOf(24));

function tooLarge(): BadRequestError {
  return new BadRequestError(
    'PHOTO_TOO_LARGE',
    `That photo is too large. Use one under ${MAX_PHOTO_PIXELS / 1_000_000} megapixels and ${MAX_PHOTO_SIDE} pixels on its longest side.`,
  );
}

function unreadable(): BadRequestError {
  return new BadRequestError('PHOTO_UNREADABLE', 'That photo could not be read. Try another file.');
}

/**
 * Smaller WebP copies of a photo, one per width in PHOTO_WIDTHS.
 *
 * Never enlarged: a photo narrower than a width is kept at its own size. The
 * EXIF orientation is applied to the pixels before resizing, because the
 * copies, like everything sharp writes by default, carry no metadata at all —
 * GPS included.
 *
 * The size is read from the header and checked before any pixel is decoded,
 * and the original is decoded once: each smaller copy is made from the one
 * above it. A file sharp cannot decode, or one too large, is refused: it would
 * be served to buyers as a broken image or one that freezes their phone.
 */
export function makePhotoSizes(bytes: Buffer): Promise<{ width: PhotoWidth; bytes: Buffer }[]> {
  return resizes(() => resize(bytes));
}

async function resize(bytes: Buffer): Promise<{ width: PhotoWidth; bytes: Buffer }[]> {
  const read = (input: Buffer) => sharp(input, { limitInputPixels: MAX_PHOTO_PIXELS });

  // The header only, so no limit here: one would call a bomb merely unreadable.
  const { width, height } = await sharp(bytes, { limitInputPixels: false })
    .metadata()
    .catch(() => {
      throw unreadable();
    });
  if (width === undefined || height === undefined) throw unreadable();
  if (width * height > MAX_PHOTO_PIXELS || width > MAX_PHOTO_SIDE || height > MAX_PHOTO_SIDE) throw tooLarge();

  try {
    const sizes: { width: PhotoWidth; bytes: Buffer }[] = [];
    let source = read(bytes).rotate();
    for (const size of [...PHOTO_WIDTHS].reverse()) {
      const copy = await source.resize({ width: size, withoutEnlargement: true }).webp({ quality: WEBP_QUALITY }).toBuffer();
      sizes.unshift({ width: size, bytes: copy });
      source = read(copy);
    }
    return sizes;
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) throw tooLarge();
    throw unreadable();
  }
}
