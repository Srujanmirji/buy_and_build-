/** What the API accepts for a listing photo: these types, up to 8MB, 30 a listing. */
import {
  LISTING_PHOTO_MAX_BYTES as MAX_PHOTO_BYTES,
  LISTING_PHOTO_TYPES as PHOTO_TYPES,
  MAX_PHOTOS,
} from '@buybuild/utils/listing-form/post-photos';

export { MAX_PHOTOS };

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

/** The chosen photo moved to the front, which makes it the cover; the rest keep their order. */
export function asCover(photos: readonly PickedPhoto[], uri: string): PickedPhoto[] {
  const chosen = photos.find((photo) => photo.uri === uri);
  return chosen ? [chosen, ...photos.filter((photo) => photo.uri !== uri)] : [...photos];
}
