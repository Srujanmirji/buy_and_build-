import { listingTextProblem } from '@buybuild/contracts/contact-details';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';

import { BadRequestError } from '../../../platform/http/app-error.js';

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
  const titleProblem = text.title === undefined ? null : listingTextProblem('title', text.title);
  if (titleProblem !== null) throw new BadRequestError('TITLE_HAS_CONTACT_DETAILS', titleProblem);
  const descriptionProblem =
    text.description === undefined ? null : listingTextProblem('description', text.description);
  if (descriptionProblem !== null) {
    throw new BadRequestError('DESCRIPTION_HAS_CONTACT_DETAILS', descriptionProblem);
  }
}
