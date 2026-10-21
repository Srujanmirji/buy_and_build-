import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profilePatch, validateProfile, type ProfileDraft } from './profileForm.ts';

const original: ProfileDraft = {
  fullName: 'Anand Kumar',
  email: 'anand@example.com',
  city: 'Hubballi',
  pincode: '580021',
  gstin: '',
};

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
  assert.equal(validateProfile({ ...original, fullName: ' ' }, original).fullName, 'Enter your name.');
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
