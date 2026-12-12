import { scrubContactDetails } from '@buybuild/contracts/contact-details';

import { BadRequestError } from '../../../platform/http/app-error.js';

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_HOSTS = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com']);

/**
 * A YouTube link as https://www.youtube.com/watch?v=ID, or null when it is
 * not one of the shapes we accept: youtube.com/watch?v=ID (www., m. or bare),
 * youtu.be/ID or www.youtube.com/shorts/ID, over http or https.
 */
export function normaliseYouTubeUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (WATCH_HOSTS.has(host) && url.pathname === '/watch') id = url.searchParams.get('v');
  else if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'www.youtube.com' && url.pathname.startsWith('/shorts/')) {
    id = url.pathname.slice('/shorts/'.length);
  }

  return id !== null && YOUTUBE_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** The stored form of a sent videoUrl; anything that is not a YouTube link is a 400. */
export function youTubeUrlOrThrow(input: string): string {
  const normalised = normaliseYouTubeUrl(input);
  if (normalised === null) throw new BadRequestError('VIDEO_URL_INVALID', 'Paste a YouTube link.');
  return normalised;
}

/**
 * Buyers reach a poster through Buy N Build, so a phone number or email in
 * the title or description is refused for every poster. The same detector as
 * the moderation hint, so a platform code like PROP-2026-000001 passes.
 */
export function assertNoContactDetails(text: { title?: string; description?: string }): void {
  if (text.title !== undefined && scrubContactDetails(text.title) !== text.title) {
    throw new BadRequestError(
      'TITLE_HAS_CONTACT_DETAILS',
      'Remove phone numbers, emails and links from the title; buyers reach you through Buy N Build.',
    );
  }
  if (
    text.description !== undefined &&
    scrubContactDetails(text.description) !== text.description
  ) {
    throw new BadRequestError(
      'DESCRIPTION_HAS_CONTACT_DETAILS',
      'Remove phone numbers, emails and links from the description; buyers reach you through Buy N Build.',
    );
  }
}
