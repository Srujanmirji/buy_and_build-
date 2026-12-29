import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UserProfile } from '@buybuild/contracts/types';
import {
  afterSave,
  canSaveProfile,
  cleanProfileField,
  draftFrom,
  firstInvalid,
  hasUnsavedProfile,
  saveWhy,
  unsavedCount,
  leaveDecision,
  profilePatch,
  profileSaveProblem,
  validateProfile,
  type ProfileDraft,
} from './profileForm.ts';

const original: ProfileDraft = {
  fullName: 'Anand Kumar',
  email: 'anand@example.com',
  city: 'Hubballi',
  pincode: '580021',
  gstin: '',
};

const profile = (over: Partial<UserProfile>): UserProfile => ({
  id: 'u1',
  phone: '+919845012345',
  role: 'buyer',
  isOnboarded: true,
  deliverySpeed: 'standard',
  interestedCategories: [],
  whatsappNotifications: false,
  ...over,
});

test('an untouched profile is valid and sends nothing', () => {
  assert.deepEqual(validateProfile(original, original), {});
  assert.deepEqual(profilePatch(original, original), {});
});

test('only what changed is sent, trimmed', () => {
  // Sending the whole form would overwrite fields nobody touched.
  assert.deepEqual(profilePatch({ ...original, city: '  Dharwad ', pincode: '580001' }, original), {
    city: 'Dharwad',
    pincode: '580001',
  });
});

test('a GSTIN typed in lower case is sent in upper case, and checked that way', () => {
  const draft = { ...original, gstin: '29abcde1234f1z5' };
  assert.deepEqual(validateProfile(draft, original), {});
  assert.deepEqual(profilePatch(draft, original), { gstin: '29ABCDE1234F1Z5' });
});

test('a name is required', () => {
  assert.equal(
    validateProfile({ ...original, fullName: ' ' }, original).fullName,
    'Enter your name.',
  );
});

test('a bad pincode, email or GSTIN is caught before it is sent', () => {
  const errors = validateProfile(
    { ...original, pincode: '058002', email: 'anand@', gstin: '29ABCDE1234' },
    original,
  );
  assert.ok(errors.pincode);
  assert.ok(errors.email);
  assert.ok(errors.gstin);
});

test('emptying a field that had a value says so, rather than silently not saving', () => {
  // The API takes a well-formed value or nothing — it cannot clear one.
  const draft = { ...original, email: '', city: '' };
  const errors = validateProfile(draft, original);

  assert.match(errors.email ?? '', /not removed/);
  assert.match(errors.city ?? '', /not removed/);
  assert.deepEqual(profilePatch(draft, original), {}, 'and no empty string is sent');
});

test('an empty optional field that was always empty is fine', () => {
  assert.deepEqual(validateProfile({ ...original, gstin: '' }, original), {});
});

test('an untouched profile has nothing unsaved, even when it has no name yet', () => {
  const nameless = { ...original, fullName: '' };
  assert.equal(hasUnsavedProfile(nameless, nameless), false);
  assert.equal(hasUnsavedProfile({ ...original, city: ' Hubballi ' }, original), false);
  assert.equal(
    unsavedCount({ ...original, city: 'Belagavi', fullName: 'Someone Else' }, original),
    2,
  );
  assert.equal(
    hasUnsavedProfile(
      { ...original, gstin: '29abcde1234f1z5' },
      { ...original, gstin: '29ABCDE1234F1Z5' },
    ),
    false,
  );
});

test('a change, and an emptied field, are unsaved', () => {
  assert.equal(hasUnsavedProfile({ ...original, city: 'Dharwad' }, original), true);
  assert.equal(hasUnsavedProfile({ ...original, email: '' }, original), true);
});

test('leaving asks only when there is something to lose, and waits for a save in flight', () => {
  assert.equal(leaveDecision({ isDirty: false, isSaving: false }), 'leave');
  assert.equal(leaveDecision({ isDirty: true, isSaving: false }), 'ask');
  assert.equal(leaveDecision({ isDirty: true, isSaving: true }), 'wait');
});

test('a save re-bases the form on the server’s answer, keeping what was typed since', () => {
  const sent = { ...original, email: 'A@Example.com', city: 'Dharwad' };
  const typedSince = { ...sent, city: 'Gadag' };
  const saved = draftFrom(profile({ email: 'a@example.com', city: 'Dharwad' }));

  const form = afterSave(typedSince, sent, saved);

  assert.deepEqual(form.original, saved);
  assert.equal(form.draft.email, 'a@example.com');
  assert.equal(form.draft.city, 'Gadag');
  assert.deepEqual(profilePatch(form.draft, form.original), { city: 'Gadag' });
});

test('pincode and GSTIN are cleaned as they are typed', () => {
  assert.equal(cleanProfileField('pincode', '58 0021x9'), '580021');
  assert.equal(cleanProfileField('gstin', '29abcde1234f1z5extra'), '29ABCDE1234F1Z5');
  assert.equal(cleanProfileField('city', ' New Delhi '), ' New Delhi ');
  // The contract's limits: longer is refused by the server without saying which field.
  assert.equal(cleanProfileField('fullName', 'a'.repeat(200)).length, 120);
  assert.equal(cleanProfileField('email', 'a'.repeat(300)).length, 200);
  assert.equal(cleanProfileField('city', 'a'.repeat(200)).length, 80);
});

test('a refused email is marked on the email field; other refusals are not', () => {
  const taken = Object.assign(new Error('That email is on another account.'), {
    status: 409,
    code: 'EMAIL_TAKEN',
  });
  assert.deepEqual(profileSaveProblem(taken), {
    field: 'email',
    message: 'That email is on another account.',
  });
  assert.deepEqual(profileSaveProblem(new Error('Could not save your profile.')), {
    field: null,
    message: 'Could not save your profile.',
  });
  assert.equal(profileSaveProblem(null), null);
});

test('a form is saved only to the account it was opened for', () => {
  assert.equal(canSaveProfile('u1', 'u1'), true);
  assert.equal(canSaveProfile(undefined, 'u1'), false, 'the session ended');
  assert.equal(canSaveProfile('u2', 'u1'), false, 'someone else signed in');
});

test('the first wrong field is the one highest on the form', () => {
  assert.equal(firstInvalid({ gstin: 'x', email: 'x' }), 'email');
  assert.equal(firstInvalid({}), undefined);
});

test('an untouched profile says why Save is off', () => {
  assert.equal(saveWhy(0), 'Change a detail to save.');
  assert.equal(saveWhy(2), '2 changes not saved');
});
