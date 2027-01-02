import {
  LISTING_TEXT_FIELDS,
  contactDetailsCode,
  hasContactDetails,
  listingContactMessage,
  listingFieldProblem,
  type ListingTextField,
} from '@buybuild/contracts/contact-details';
import { areaProblem } from '@buybuild/contracts/listing-rules';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';

import { assertCleanText } from '../../../platform/content/word-filter.js';
import { BadRequestError } from '../../../platform/http/app-error.js';

/** The stored form of a sent videoUrl; anything that is not a YouTube link is a 400. */
export function youTubeUrlOrThrow(input: string): string {
  const normalised = normaliseYouTubeUrl(input);
  if (normalised === null) throw new BadRequestError('VIDEO_URL_INVALID', 'Paste a YouTube link.');
  return normalised;
}

/** Each public text field as the poster may send it: a string, a list of them, or nothing. */
export type ListingText = Partial<Record<ListingTextField, string | readonly string[] | null>>;

/** Every check on the text a poster types, for each place it is saved or published. */
export function assertListingText(text: ListingText): void {
  assertNoContactDetails(text);
  const emoji = typeof text.localityPublic === 'string' ? areaProblem(text.localityPublic) : null;
  if (emoji) throw new BadRequestError('LOCALITY_PUBLIC_HAS_EMOJI', emoji);
  assertCleanText(
    Object.fromEntries(
      (Object.keys(LISTING_TEXT_FIELDS) as ListingTextField[]).map((field) => {
        const value = text[field];
        return [field, value == null || typeof value === 'string' ? value : value.join(', ')];
      }),
    ),
  );
}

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
  if (found !== null) throw new BadRequestError(contactDetailsCode(found.field), found.problem);
}

/** The first public text field with contact details in it, and what to say, or null. */
export function contactProblem(text: ListingText): { field: ListingTextField; problem: string } | null {
  const fields = Object.keys(LISTING_TEXT_FIELDS) as ListingTextField[];
  for (const field of fields) {
    const problem = listingFieldProblem(field, text[field]);
    if (problem !== null) return { field, problem };
  }
  // The short fields sit side by side on the page, so a number split across
  // two of them ("98450" and "12345") is still a number: the field that
  // completes it is the one named.
  let together = '';
  for (const field of fields.filter((name) => !LONG_OR_CODE.has(name))) {
    const value = text[field];
    if (value == null || value.length === 0) continue;
    together = [together, typeof value === 'string' ? value : value.join(', ')].filter(Boolean).join(', ');
    if (hasContactDetails(together)) return { field, problem: listingContactMessage(field) };
  }
  return null;
}

// Read apart from the rest: the title and description, and a RERA number whose
// digits are judged as a code.
const LONG_OR_CODE: ReadonlySet<ListingTextField> = new Set(['title', 'description', 'reraNumber']);
