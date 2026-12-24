import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import type { QueuedPhoto } from '../../photoQueue';

/** A picked photo shows from the phone; a server copy needs the session, as a draft is private. */
export function sourceOf(photo: QueuedPhoto, token: string | null): { source: string | null; headers?: Record<string, string> } {
  if (photo.uri) return { source: photo.uri };
  const source = imageUri(photo.url, API_BASE_URL);
  // The session goes only to the API itself, never to another host a URL might name.
  const isApi = source?.startsWith(API_BASE_URL.endsWith('/') ? API_BASE_URL : `${API_BASE_URL}/`) ?? false;
  return { source, headers: token && isApi ? { Authorization: `Bearer ${token}` } : undefined };
}
