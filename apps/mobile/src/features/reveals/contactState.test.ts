import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ContactRevealSummary } from '@buybuild/contracts/types';
import {
  allowanceResetsOn,
  contactState,
  formatPhone,
  formatPhoneShort,
  formatPhoneUnbroken,
  inlineNote,
  isLeadEdited,
  leadSubjectLine,
  revealErrorMessage,
} from './contactState.ts';

const summary = (over: Partial<ContactRevealSummary> = {}): ContactRevealSummary => ({
  monthlyQuota: 5,
  revealsRemaining: 5,
  items: [],
  ...over,
});

const base = {
  isSignedIn: true,
  hasError: false,
  subjectType: 'listing' as const,
  subjectCode: 'PROP-2026-580608',
};

test('signed out is asked to sign in, whatever else is known', () => {
  assert.deepEqual(contactState({ ...base, isSignedIn: false, summary: summary() }), {
    kind: 'signed_out',
  });
});

test('a saved sign-in still being read, or that could not be checked, is never asked to sign in', () => {
  const nobody = { ...base, isSignedIn: false, summary: undefined };
  assert.deepEqual(contactState({ ...nobody, isRestoring: true }), { kind: 'loading' });
  const unchecked = contactState({ ...nobody, isUnchecked: true });
  assert.deepEqual(unchecked, { kind: 'unavailable', isSignIn: true });
  // It was the sign-in that failed: no allowance was ever asked for.
  assert.equal(inlineNote(unchecked, 'the owner', false), 'Couldn’t check your sign-in.');
  assert.equal(inlineNote({ kind: 'unavailable' }, 'the owner', false), 'Couldn’t check your free reveals.');
});

test('an allowance that has not loaded is loading, not zero', () => {
  // Treating "not loaded yet" as "none left" would flash a refusal at
  // everybody who opens a property.
  assert.deepEqual(contactState({ ...base, summary: undefined }), { kind: 'loading' });
});

test('a failed allowance check is its own state, not a refusal', () => {
  assert.deepEqual(contactState({ ...base, hasError: true, summary: undefined }), {
    kind: 'unavailable',
  });
});

test('with reveals left, revealing costs one', () => {
  assert.deepEqual(contactState({ ...base, summary: summary({ revealsRemaining: 3 }) }), {
    kind: 'can_reveal',
    remaining: 3,
    quota: 5,
    isFree: false,
  });
});

test('with none left, a new number is refused', () => {
  assert.deepEqual(contactState({ ...base, summary: summary({ revealsRemaining: 0 }) }), {
    kind: 'quota_reached',
    quota: 5,
  });
});

test('a number already revealed stays free, even with none left', () => {
  // The server gives it back at no cost. Telling them they have run out would
  // be refusing something they already have.
  const state = contactState({
    ...base,
    summary: summary({
      revealsRemaining: 0,
      items: [
        {
          id: 'r1',
          subjectType: 'listing',
          subjectCode: 'PROP-2026-580608',
          subjectName: 'Ravi',
          phone: '+919845012345',
          revealedAt: '2026-10-01T10:00:00.000Z',
        },
      ],
    }),
  });

  assert.equal(state.kind, 'can_reveal');
  assert.equal(state.kind === 'can_reveal' && state.isFree, true);
});

test('the same code on a different kind of thing is not the same reveal', () => {
  const state = contactState({
    ...base,
    subjectType: 'provider',
    summary: summary({
      revealsRemaining: 0,
      items: [
        {
          id: 'r1',
          subjectType: 'listing',
          subjectCode: 'PROP-2026-580608',
          subjectName: 'Ravi',
          phone: '+919845012345',
          revealedAt: '2026-10-01T10:00:00.000Z',
        },
      ],
    }),
  });

  assert.equal(state.kind, 'quota_reached');
});

test('no state but the revealed one can carry a phone number', () => {
  // The contact-gating rule, checked at the shape: a locked number is absent.
  for (const state of [
    contactState({ ...base, isSignedIn: false, summary: summary() }),
    contactState({ ...base, summary: undefined }),
    contactState({ ...base, hasError: true, summary: undefined }),
    contactState({ ...base, summary: summary() }),
    contactState({ ...base, summary: summary({ revealsRemaining: 0 }) }),
  ]) {
    assert.doesNotMatch(JSON.stringify(state), /phone|\+91|\d{10}/, state.kind);
  }
});

test('the allowance comes back on the first of next month, December included', () => {
  assert.equal(allowanceResetsOn(undefined, new Date(2026, 9, 5)), '1 November');
  assert.equal(allowanceResetsOn(undefined, new Date(2026, 11, 20)), '1 January');
});

test("the server's reset date wins over the phone's clock, read in India time", () => {
  const state = contactState({ ...base, summary: summary({ revealsRemaining: 0, resetsAt: '2026-12-31T18:30:00.000Z' }) });
  assert.equal(state.kind === 'quota_reached' && state.resetsAt, '2026-12-31T18:30:00.000Z');
  assert.equal(allowanceResetsOn('2026-12-31T18:30:00.000Z', new Date(2030, 4, 5)), '1 January');
});

test('an Indian mobile number is spaced the way people read it out', () => {
  assert.equal(formatPhone('+919845012345'), '+91 98450 12345');
  assert.equal(formatPhone('+14155550123'), '+14155550123');
  assert.equal(formatPhoneUnbroken('+919845012345'), '+91\u00a098450\u00a012345');
});

test('a lead says whether the buyer revealed the number or wrote an enquiry', () => {
  assert.equal(
    leadSubjectLine({ kind: 'reveal', subjectName: '2 BHK near Vidyanagar', subjectCode: 'PROP-1' }),
    'Asked about 2 BHK near Vidyanagar',
  );
  assert.equal(
    leadSubjectLine({ kind: 'enquiry', subjectName: 'Sky Gardens', subjectCode: 'PRJ-1' }),
    'Sent an enquiry about Sky Gardens',
  );
  assert.equal(leadSubjectLine({ kind: 'enquiry', subjectName: '', subjectCode: 'PRJ-1' }), 'Sent an enquiry about PRJ-1');
});

test('an owner who asked agents not to call is said plainly; anything else in the server\'s words', () => {
  assert.equal(
    revealErrorMessage({ message: 'The owner of this property has asked not to be contacted by agents or builders.', code: 'OWNER_PREFERS_NO_AGENTS' }),
    'This owner has asked not to be contacted by agents.',
  );
  assert.equal(revealErrorMessage({ message: 'This listing is no longer available.', code: 'NOT_FOUND' }), 'This listing is no longer available.');
  assert.equal(revealErrorMessage(new Error('Could not show that number.')), 'Could not show that number.');
});

test('signed out, the note names no allowance: the admin sets it, and only the server knows it', () => {
  const note = inlineNote({ kind: 'signed_out' }, 'the owner', false);

  assert.doesNotMatch(note, /five|\b\d+\b/i);
  assert.match(note, /sign in/i);
  assert.match(note, /free/i);
});

test('signed in, the note quotes the allowance the server sent', () => {
  const note = inlineNote({ kind: 'can_reveal', remaining: 6, quota: 7, isFree: false }, 'the owner', false);

  assert.match(note, /6 of your 7 free reveals/);
});

test('the property page shows the number without the country code, and leaves other numbers alone', () => {
  assert.equal(formatPhoneShort('+919845012345'), '98450 12345');
  assert.equal(formatPhoneShort('+14155550123'), '+14155550123');
});

test('a lead is edited once its status or note differs from what was saved', () => {
  const saved = { status: 'new', note: null } as const;
  assert.equal(isLeadEdited(saved, 'new', ''), false);
  assert.equal(isLeadEdited(saved, 'new', '  '), false);
  assert.equal(isLeadEdited(saved, 'called', ''), true);
  assert.equal(isLeadEdited(saved, 'new', 'Call on Monday'), true);
  assert.equal(isLeadEdited({ status: 'new', note: 'Call on Monday' }, 'new', 'Call on Monday '), false);
});
