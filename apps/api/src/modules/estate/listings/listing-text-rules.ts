import { LISTING_TEXT_FIELDS, listingTextProblem, type ListingTextField } from '@buybuild/contracts/contact-details';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';

import { BadRequestError } from '../../../platform/http/app-error.js';

/** The stored form of a sent videoUrl; anything that is not a YouTube link is a 400. */
export function youTubeUrlOrThrow(input: string): string {
  const normalised = normaliseYouTubeUrl(input);
  if (normalised === null) throw new BadRequestError('VIDEO_URL_INVALID', 'Paste a YouTube link.');
  return normalised;
}

/** Each public text field as the poster may send it: a string, a list of them, or nothing. */
export type ListingText = Partial<Record<ListingTextField, string | readonly string[] | null>>;

/**
 * Buyers reach a poster through Buy N Build, so a phone number or email in
 * any text a buyer reads (title, description, locality, landmark, directions,
 * project, tower or PG name, RERA number, tags) is refused for every poster.
 * The same detector as the moderation hint, so a platform code like
 * PROP-2026-000001 passes. TITLE_HAS_CONTACT_DETAILS, LANDMARK_HAS_..., one
 * code per field, so the form can put the message on the field.
 */
export function assertNoContactDetails(text: ListingText): void {
  const found = contactProblem(text);
  if (found !== null) {
    throw new BadRequestError(`${found.field.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}_HAS_CONTACT_DETAILS`, found.problem);
  }
}

/** The first public text field with contact details in it, and what to say, or null. */
export function contactProblem(text: ListingText): { field: ListingTextField; problem: string } | null {
  for (const field of Object.keys(LISTING_TEXT_FIELDS) as ListingTextField[]) {
    const value = text[field];
    // A list is read together too: a number split across two tags is still a number.
    const values = value == null ? [] : typeof value === 'string' ? [value] : [...value, value.join(', ')];
    for (const one of values) {
      const problem = listingTextProblem(field, one);
      if (problem !== null) return { field, problem };
    }
  }
  return null;
}
