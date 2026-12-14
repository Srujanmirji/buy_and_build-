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

/** One line for the whole set, said as each one lands rather than as bytes move. */
export function uploadProgress(items: readonly { status: PhotoStatus }[]): string {
  const done = items.filter((item) => item.status === 'uploaded').length;
  const going = items.filter((item) => item.status === 'uploading' || item.status === 'waiting').length;
  const failed = items.length - done - going;
  if (going > 0) return `Uploading: ${done} of ${done + going + failed} uploaded.`;
  if (failed > 0) return `${failed} did not upload. Retry, or remove ${failed === 1 ? 'it' : 'them'} to go on.`;
  return done > 0 ? `All ${done} uploaded.` : '';
}

export const PHOTO_FAILED_HOLD = 'A photo did not upload. Retry it, or remove it, to go on.';
export const PHOTO_UPLOADING_HOLD = 'Your photos are still uploading. Continue once they are up.';
export const PHOTO_HOLDS: readonly string[] = [PHOTO_FAILED_HOLD, PHOTO_UPLOADING_HOLD];

/** Why the photos step cannot be left yet, or '' when every photo is on the draft. */
export function photoHold(photos: readonly { status: string }[]): string {
  if (photos.some((photo) => photo.status === 'failed')) return PHOTO_FAILED_HOLD;
  return photos.some((photo) => photo.status !== 'uploaded') ? PHOTO_UPLOADING_HOLD : '';
}
