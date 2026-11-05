/** What the API accepts for a listing photo: these types, up to 8MB, 20 a listing. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS = 20;

export interface PickedPhoto {
  uri: string;
  mimeType: string;
  fileSize: number | null;
}

/** Why a picked photo cannot be uploaded, or null when it can. */
export function photoProblem(photo: Pick<PickedPhoto, 'mimeType' | 'fileSize'>): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(photo.mimeType)) {
    return 'Choose JPEG, PNG or WebP photos.';
  }
  if (photo.fileSize !== null && photo.fileSize > MAX_PHOTO_BYTES) {
    return 'One photo is over 8MB. Choose a smaller one.';
  }
  return null;
}

/** The picked photos added to the ones already chosen, without repeats and within the limit. */
export function withPicked(current: readonly PickedPhoto[], picked: readonly PickedPhoto[]): PickedPhoto[] {
  const seen = new Set(current.map((photo) => photo.uri));
  return [...current, ...picked.filter((photo) => !seen.has(photo.uri))].slice(0, MAX_PHOTOS);
}
