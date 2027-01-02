import { contactDetailsCode, listingContactMessage } from '@buybuild/contracts/contact-details';
import { REFUSED_FILE_WORDS, fileRefusal } from '@buybuild/utils/listing-form/post-photos';
import { FORM_TEXT_FIELDS, type OwnerListingDraft, type PostStep } from '@buybuild/utils/listing-form/post-property';

/**
 * What a refused save, post or upload says, and which answer it is about.
 * The API answers with a code and a sentence written for a person; the
 * sentence is used as sent, and the code decides which field carries it, as
 * on the website. Pure, so it is tested without a phone.
 */

export interface Refusal {
  message: string;
  /** The answer the refusal belongs on, when it is about one. */
  field?: keyof OwnerListingDraft;
  /** The step that asks that answer. */
  step?: PostStep;
}

/** The sentences used when a response carries a code but no usable sentence (an older API, a proxy's page). */
const DEFAULT_MESSAGE: Record<string, string> = {
  PROFESSIONAL_CANNOT_POST_AS_OWNER:
    'Your account is registered as an agent or builder, so post this as an agent or builder. It is checked before it goes live.',
  LISTING_LIMIT_REACHED: 'You have reached the number of listings and drafts an account can hold. Delete one you no longer need first.',
  STORAGE_QUOTA_EXCEEDED:
    'Your listings have reached their storage limit. Remove photos or videos you no longer need, then try again.',
  ...Object.fromEntries(REFUSED_FILE_WORDS),
};

/** Refusals that name one answer: the website's own table, so the two say the same thing in the same place. */
const FIELD_FOR_CODE: Record<string, { field: keyof OwnerListingDraft; step: PostStep; message?: string }> = {
  PROFESSIONAL_CANNOT_POST_AS_OWNER: { field: 'role', step: 'basics' },
  VIDEO_URL_INVALID: { field: 'videoUrl', step: 'photos', message: 'Paste a YouTube link.' },
  // A PG's rents are stopped on the details step, before they can be sent.
  RENT_TOO_HIGH: { field: 'price', step: 'pricing' },
  SALE_PRICE_TOO_HIGH: { field: 'price', step: 'pricing' },
  LOCALITY_PUBLIC_HAS_EMOJI: { field: 'locality', step: 'location' },
  INVALID_VISIT_TIMES: { field: 'visitFrom', step: 'review' },
  SECONDARY_PHONE_IS_YOURS: { field: 'secondaryPhone', step: 'review' },
  PHONE_NOT_SUPPORTED: { field: 'secondaryPhone', step: 'review' },
  // TITLE_HAS_CONTACT_DETAILS, LANDMARK_HAS_CONTACT_DETAILS...: every public text field is checked on its own step.
  ...Object.fromEntries(
    FORM_TEXT_FIELDS.map(({ key, field, step }) => [
      contactDetailsCode(field),
      { field: key, step, message: listingContactMessage(field) },
    ]),
  ),
};

/** The API's code on a failure, whichever way the failure was raised. */
export function codeOf(cause: unknown): string | null {
  if (typeof cause !== 'object' || cause === null || !('code' in cause)) return null;
  return typeof cause.code === 'string' && cause.code !== '' ? cause.code : null;
}

const sentenceOf = (cause: unknown): string => (cause instanceof Error ? cause.message.trim() : '');

/** A refused save or post: the sentence to show and, when the code names one, the answer it goes on. */
export function refusalFor(cause: unknown, fallback: string): Refusal {
  const code = codeOf(cause);
  const named = code ? FIELD_FOR_CODE[code] : undefined;
  const message = sentenceOf(cause) || (code ? (named?.message ?? DEFAULT_MESSAGE[code]) : undefined) || fallback;
  return named ? { message, field: named.field, step: named.step } : { message };
}

/** The server's ways of saying a photo is too big: its pixels, its bytes, or the request itself. */
export const TOO_LARGE_CODES: ReadonlySet<string> = new Set(['PHOTO_TOO_LARGE', 'FILE_TOO_LARGE', 'PAYLOAD_TOO_LARGE']);

/** Refusals where the same file will be refused again however often it is sent: the website's own list. */
export const HOPELESS_CODES: ReadonlySet<string> = new Set(REFUSED_FILE_WORDS.keys());

/**
 * Why a photo or video upload is refused, or null when it may be a passing
 * fault. Said once, instead of leaving a silent "failed" tile; a full quota
 * can be retried once room is made.
 */
export function mediaRefusal(cause: unknown): string | null {
  const code = codeOf(cause);
  const sentence = sentenceOf(cause);
  if (code === 'STORAGE_QUOTA_EXCEEDED') return sentence || DEFAULT_MESSAGE[code] || null;
  return fileRefusal(code, sentence);
}

/** A refusal pinned to an answer, with the step it was pinned on. */
export interface HeldRefusal {
  step: PostStep;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
}

/** The held refusal's errors, only on the step they belong to: going back to another step must not carry them there. */
export function refusalErrorsOn(held: HeldRefusal | null, step: PostStep): HeldRefusal['errors'] {
  return held && held.step === step ? held.errors : {};
}
