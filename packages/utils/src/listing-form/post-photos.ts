/**
 * The photos step's rules, shared by the website's post page and the app's
 * posting wizard: what the server takes, how a pick is trimmed to fit, and
 * what the owner is told while photos go up.
 */

/** The photo types the server takes, and how big one may be. */
export const LISTING_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const LISTING_PHOTO_MAX_BYTES = 8 * 1024 * 1024;
/** How many live photos and floor plans a listing holds; media an admin removed does not count. */
export const MAX_PHOTOS = 30;
export const MAX_FLOOR_PLANS = 10;

/** A picked file as far as these rules care: its type, and its size when the picker knows it. */
export interface PhotoFile {
  type: string;
  size: number | null;
}

/** The picked files that may be sent, up to the room left, and why any were not kept. */
export function pickPhotos<T extends PhotoFile>(
  files: readonly T[],
  have: number,
  max: number,
  noun: string,
): { kept: T[]; problem: string } {
  const accepted = files.filter(
    (file) =>
      (LISTING_PHOTO_TYPES as readonly string[]).includes(file.type) &&
      (file.size === null || file.size <= LISTING_PHOTO_MAX_BYTES),
  );
  const kept = accepted.slice(0, Math.max(0, max - have));
  const problem = [
    accepted.length < files.length ? `Some files were skipped: ${noun} must be JPEG, PNG or WebP, under 8 MB.` : '',
    accepted.length > kept.length ? `Up to ${max} ${noun} — the rest were left out.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return { kept, problem };
}

export type PhotoStatus = 'waiting' | 'uploading' | 'uploaded' | 'failed';

export const PHOTO_STATUS_TEXT: Record<PhotoStatus, string> = {
  waiting: 'Waiting to upload',
  uploading: 'Uploading…',
  uploaded: 'Uploaded',
  failed: 'Did not upload',
};

/** Whether any that failed is offered a Retry; `canRetry` is what decides that on its own tile. */
const canRetryAny = <T extends { status: string }>(items: readonly T[], canRetry: (item: T) => boolean) =>
  items.some((item) => item.status === 'failed' && canRetry(item));

/** One line for the whole set, said as each one lands rather than as bytes move. */
export function uploadProgress<T extends { status: PhotoStatus }>(
  items: readonly T[],
  canRetry: (item: T) => boolean,
): string {
  const done = items.filter((item) => item.status === 'uploaded').length;
  const going = items.filter((item) => item.status === 'uploading' || item.status === 'waiting').length;
  const failed = items.length - done - going;
  if (going > 0) return `Uploading: ${done} of ${done + going + failed} uploaded.`;
  if (failed > 0) {
    const remove = canRetryAny(items, canRetry) ? 'Retry, or remove' : 'Remove';
    return `${failed} did not upload. ${remove} ${failed === 1 ? 'it' : 'them'} to go on.`;
  }
  return done > 0 ? `All ${done} uploaded.` : '';
}

export const PHOTO_FAILED_HOLD = 'A photo did not upload. Retry it, or remove it, to go on.';
/** When none that failed can ever go up. */
export const PHOTO_REFUSED_HOLD = 'A photo did not upload. Remove it to go on.';
export const PHOTO_UPLOADING_HOLD = 'Your photos are still uploading. Continue once they are up.';
export const PHOTO_HOLDS: readonly string[] = [PHOTO_FAILED_HOLD, PHOTO_REFUSED_HOLD, PHOTO_UPLOADING_HOLD];

/** Why the photos step cannot be left yet, or '' when every photo is on the draft. */
export function photoHold<T extends { status: string }>(photos: readonly T[], canRetry: (photo: T) => boolean): string {
  if (photos.some((photo) => photo.status === 'failed')) {
    return canRetryAny(photos, canRetry) ? PHOTO_FAILED_HOLD : PHOTO_REFUSED_HOLD;
  }
  return photos.some((photo) => photo.status !== 'uploaded') ? PHOTO_UPLOADING_HOLD : '';
}

const TOO_LARGE = 'That file is too large. Choose a smaller one.';
/**
 * The API's codes for a photo, video or voice-over it refuses for what the file
 * is: the same file is refused again however often it is sent. Each has words
 * for an answer that carries none.
 */
export const REFUSED_FILE_WORDS: ReadonlyMap<string, string> = new Map([
  ['PHOTO_TOO_LARGE', 'That photo is too large. Use one under 50 megapixels and 12000 pixels on its longest side.'],
  ['FILE_TOO_LARGE', TOO_LARGE],
  ['PAYLOAD_TOO_LARGE', TOO_LARGE],
  ['FILE_TYPE_NOT_ALLOWED', 'That type of file cannot be used. Choose another one.'],
  ['PHOTO_UNREADABLE', 'That photo could not be read. Try another one.'],
  ['IMAGE_UNREADABLE', 'That photo could not be read. Try another one.'],
  ['MEDIA_UNREADABLE', 'That file could not be read. Save a new copy of it and send that one.'],
]);

/** Why a file can never go up, in the server's words when it sent any; null when sending it again may work. */
export function fileRefusal(code: string | null | undefined, sentence: string): string | null {
  const words = REFUSED_FILE_WORDS.get(code ?? '');
  if (words === undefined) return null;
  // The server's sentence for an oversize request is about any request ("Shorten the text...").
  return code === 'PAYLOAD_TOO_LARGE' ? words : sentence.trim() || words;
}
