import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOPELESS_CODES, codeOf, mediaRefusal, refusalErrorsOn, refusalFor } from './postErrors.ts';

/** The shape of lib/api's ApiError, without its React Native imports. */
class Refused extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

test('an agent or builder posting as the owner is refused on the "I am" answer', () => {
  const refusal = refusalFor(new Refused('Post this as an agent or builder.', 'PROFESSIONAL_CANNOT_POST_AS_OWNER'), 'x');
  assert.deepEqual(refusal, { message: 'Post this as an agent or builder.', field: 'role', step: 'basics' });
});

test('a refusal that names an answer lands on that answer', () => {
  const cases: [string, string, string][] = [
    ['TITLE_HAS_CONTACT_DETAILS', 'title', 'photos'],
    ['DESCRIPTION_HAS_CONTACT_DETAILS', 'description', 'photos'],
    ['LANDMARK_HAS_CONTACT_DETAILS', 'landmark', 'location'],
    ['LOCALITY_PUBLIC_HAS_CONTACT_DETAILS', 'locality', 'location'],
    ['DIRECTIONS_HAS_CONTACT_DETAILS', 'directions', 'location'],
    ['PG_NAME_HAS_CONTACT_DETAILS', 'pgName', 'details'],
    ['RERA_NUMBER_HAS_CONTACT_DETAILS', 'reraNumber', 'details'],
    ['LOCALITY_PUBLIC_HAS_EMOJI', 'locality', 'location'],
    ['RENT_TOO_HIGH', 'price', 'pricing'],
    ['SALE_PRICE_TOO_HIGH', 'price', 'pricing'],
  ];
  for (const [code, field, step] of cases) {
    const refusal = refusalFor(new Refused('Remove the phone number.', code), 'x');
    assert.equal(refusal.field, field, code);
    assert.equal(refusal.step, step, code);
    assert.equal(refusal.message, 'Remove the phone number.');
  }
});

test('a contact refusal with no sentence still says what to remove', () => {
  const refusal = refusalFor(new Refused('', 'TITLE_HAS_CONTACT_DETAILS'), 'x');
  assert.match(refusal.message, /phone number|email/i);
});

test('the listing cap, the storage quota and an oversize photo are said in words, with no field', () => {
  for (const code of ['LISTING_LIMIT_REACHED', 'STORAGE_QUOTA_EXCEEDED', 'PHOTO_TOO_LARGE']) {
    const own = refusalFor(new Refused('Server words.', code), 'x');
    assert.deepEqual(own, { message: 'Server words.' }, code);
    const blank = refusalFor(new Refused('', code), 'fallback');
    assert.notEqual(blank.message, 'fallback', code);
    assert.equal(blank.field, undefined);
  }
});

test('an unknown failure keeps its own sentence, then the fallback', () => {
  assert.deepEqual(refusalFor(new Error('Offline.'), 'x'), { message: 'Offline.' });
  assert.deepEqual(refusalFor(new Error(''), 'Could not save.'), { message: 'Could not save.' });
  assert.deepEqual(refusalFor('boom', 'Could not save.'), { message: 'Could not save.' });
  assert.deepEqual(refusalFor(null, 'Could not save.'), { message: 'Could not save.' });
});

test('only a photo that can never go up is said at once; a passing fault stays a Retry', () => {
  assert.equal(mediaRefusal(new Refused('Storage is full.', 'STORAGE_QUOTA_EXCEEDED')), 'Storage is full.');
  assert.match(mediaRefusal(new Refused('', 'PHOTO_TOO_LARGE')) ?? '', /too large/);
  assert.equal(mediaRefusal(new Refused('Timed out.')), null);
  assert.equal(mediaRefusal(new Refused('Busy.', 'RATE_LIMITED')), null);
  assert.equal(mediaRefusal(new TypeError('Network request failed')), null);
});

test('a file the server can never take is said in words, even when it sent none', () => {
  for (const code of ['PHOTO_UNREADABLE', 'IMAGE_UNREADABLE', 'MEDIA_UNREADABLE', 'FILE_TYPE_NOT_ALLOWED', 'FILE_TOO_LARGE']) {
    assert.ok(HOPELESS_CODES.has(code), code);
    assert.equal(mediaRefusal(new Refused('Server words.', code)), 'Server words.', code);
  }
  for (const code of HOPELESS_CODES) assert.ok(mediaRefusal(new Refused('', code)), code);
});

test('codeOf reads a code from anything that has one', () => {
  assert.equal(codeOf(new Refused('x', 'A_CODE')), 'A_CODE');
  assert.equal(codeOf(new Error('x')), null);
  assert.equal(codeOf(undefined), null);
  assert.equal(codeOf({ code: 4 }), null);
});

test('a refusal pinned to one step shows only on that step', () => {
  const held = { step: 'photos' as const, errors: { title: 'Remove the phone number.' } };
  assert.deepEqual(refusalErrorsOn(held, 'photos'), held.errors);
  assert.deepEqual(refusalErrorsOn(held, 'basics'), {});
  assert.deepEqual(refusalErrorsOn(null, 'photos'), {});
});
