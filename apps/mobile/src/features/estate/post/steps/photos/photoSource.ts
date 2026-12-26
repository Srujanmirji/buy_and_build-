import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { API_BASE_URL } from '@/lib/config';
import { privateImage, type PrivateImage } from '@/lib/images';
import type { QueuedPhoto } from '../../photoQueue';

/** A picked photo shows from the phone; a server copy needs the session, as a draft is private. */
export function sourceOf(photo: QueuedPhoto, token: string | null): PrivateImage {
  return photo.uri ? { source: photo.uri } : privateImage(photo.url, token, API_BASE_URL);
}

/** What a photo shows, in the design's plainer words. */
export const PHOTO_TAG_NAMES = { ...PHOTO_TAG_LABELS, exterior: 'Outside' };
