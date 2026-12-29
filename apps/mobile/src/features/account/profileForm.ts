import type { UpdateProfileRequest, UserProfile } from '@buybuild/contracts/types';

/** The editable fields, as the text a person typed. */
export interface ProfileDraft {
  fullName: string;
  email: string;
  city: string;
  pincode: string;
  gstin: string;
}

export type ProfileField = keyof ProfileDraft;
type Field = ProfileField;

export function draftFrom(profile: UserProfile): ProfileDraft {
  return {
    fullName: profile.fullName ?? '',
    email: profile.email ?? '',
    city: profile.city ?? '',
    pincode: profile.pincode ?? '',
    gstin: profile.gstin ?? '',
  };
}

const PINCODE = /^[1-9][0-9]{5}$/;
// The same shape the contract and the database both enforce.
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
// Deliberately loose: the server checks properly. This only catches a typo
// before a round trip, without rejecting an address that is merely unusual.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * What is wrong with the draft, field by field. Empty means it can be saved.
 *
 * Email, city and GSTIN can be changed but not removed — the API accepts a
 * well-formed value or nothing, never an empty one. Emptying a field that had
 * a value says so, rather than quietly not saving the change the person made.
 */
export function validateProfile(
  draft: ProfileDraft,
  original: ProfileDraft,
): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  const value = (field: Field) => draft[field].trim();
  const removed = (field: Field) => value(field) === '' && original[field].trim() !== '';

  if (value('fullName').length < 2) errors.fullName = 'Enter your name.';

  if (removed('email')) errors.email = 'Your email can be changed here, not removed.';
  else if (value('email') !== '' && !EMAIL.test(value('email')))
    errors.email = 'This email is not complete. It should look like name@example.com.';

  if (removed('city')) errors.city = 'Your city can be changed here, not removed.';

  if (removed('pincode')) errors.pincode = 'Your pincode can be changed here, not removed.';
  else if (value('pincode') !== '' && !PINCODE.test(value('pincode')))
    errors.pincode = 'Enter a 6-digit pincode.';

  if (removed('gstin')) errors.gstin = 'Your GSTIN can be changed here, not removed.';
  else if (value('gstin') !== '' && !GSTIN.test(value('gstin').toUpperCase())) {
    errors.gstin = 'A GSTIN is 15 characters, like 29ABCDE1234F1Z5.';
  }

  return errors;
}

const FIELDS = ['fullName', 'email', 'city', 'pincode', 'gstin'] as const;

/** The first field with an error, top to bottom: the one to go to. */
export function firstInvalid(errors: Partial<Record<Field, string>>): Field | undefined {
  return FIELDS.find((field) => errors[field] !== undefined);
}

/** A field as it would be saved. */
const normalised = (field: Field, text: string) =>
  field === 'gstin' ? text.trim().toUpperCase() : text.trim();

/**
 * Whether leaving would lose something. Not the patch and not the errors: an
 * emptied field sends nothing yet is a change, and an account with no name has
 * an error before anyone has typed.
 */
export function hasUnsavedProfile(draft: ProfileDraft, original: ProfileDraft): boolean {
  return unsavedCount(draft, original) > 0;
}

/** How many fields differ from what is saved. */
export function unsavedCount(draft: ProfileDraft, original: ProfileDraft): number {
  return FIELDS.filter(
    (field) => normalised(field, draft[field]) !== normalised(field, original[field]),
  ).length;
}

/** Why Save is off, in the place where the count of changes stands. */
export function saveWhy(changes: number): string {
  if (changes === 0) return 'Change a detail to save.';
  return changes === 1 ? '1 change not saved' : `${changes} changes not saved`;
}

/** A draft belongs to the account it was opened for, and the session can change under an open form. */
export function canSaveProfile(sessionUserId: string | undefined, profileId: string): boolean {
  return sessionUserId === profileId;
}

/** Back or Done: go, ask "discard your changes?", or stay until the save answers. */
export function leaveDecision({
  isDirty,
  isSaving,
}: {
  isDirty: boolean;
  isSaving: boolean;
}): 'leave' | 'ask' | 'wait' {
  if (isSaving) return 'wait';
  return isDirty ? 'ask' : 'leave';
}

/**
 * The form after a save: the server's answer is what is saved now, and it
 * replaces what was sent. Anything typed since stays.
 */
export function afterSave(
  draft: ProfileDraft,
  sent: ProfileDraft,
  saved: ProfileDraft,
): { draft: ProfileDraft; original: ProfileDraft } {
  const next = { ...saved };
  for (const field of FIELDS) {
    if (draft[field] !== sent[field]) next[field] = draft[field];
  }
  return { draft: next, original: saved };
}

/** The API's longest (UpdateProfileRequest). It refuses more without saying which field. */
const MAX_LENGTH = { fullName: 120, email: 200, city: 80 } as const;

/** What a field takes as it is typed. */
export function cleanProfileField(field: Field, text: string): string {
  if (field === 'pincode') return text.replace(/\D/g, '').slice(0, 6);
  if (field === 'gstin') return text.toUpperCase().slice(0, 15);
  return text.slice(0, MAX_LENGTH[field]);
}

/** A failed save, and the field it is about. Read by shape: node tests cannot load ApiError. */
export function profileSaveProblem(
  error: Error | null,
): { field: Field | null; message: string } | null {
  if (error === null) return null;
  const isEmailTaken = (error as { code?: unknown }).code === 'EMAIL_TAKEN';
  return { field: isEmailTaken ? 'email' : null, message: error.message };
}

/**
 * Only what changed, trimmed, and never an empty string. Sending the whole
 * form would rewrite fields the person never touched — including ones another
 * screen changed a moment ago.
 */
export function profilePatch(draft: ProfileDraft, original: ProfileDraft): UpdateProfileRequest {
  const patch: UpdateProfileRequest = {};
  const changed = (field: Field, normalise: (s: string) => string = (s) => s.trim()) => {
    const next = normalise(draft[field]);
    return next !== '' && next !== normalise(original[field]) ? next : undefined;
  };

  const fullName = changed('fullName');
  const email = changed('email');
  const city = changed('city');
  const pincode = changed('pincode');
  const gstin = changed('gstin', (s) => s.trim().toUpperCase());

  if (fullName !== undefined) patch.fullName = fullName;
  if (email !== undefined) patch.email = email;
  if (city !== undefined) patch.city = city;
  if (pincode !== undefined) patch.pincode = pincode;
  if (gstin !== undefined) patch.gstin = gstin;

  return patch;
}
