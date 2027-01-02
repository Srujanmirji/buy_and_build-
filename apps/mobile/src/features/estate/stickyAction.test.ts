import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ContactState } from '../reveals/contactState.ts';
import { canOpenContact, listingStanding, stickyAction, type ListingStanding } from './stickyAction.ts';

const CAN: ContactState = { kind: 'can_reveal', remaining: 5, quota: 5, isFree: false };
const CONTACTS: ContactState[] = [
  CAN,
  { kind: 'can_reveal', remaining: 0, quota: 5, isFree: true },
  { kind: 'signed_out' },
  { kind: 'loading' },
  { kind: 'unavailable' },
  { kind: 'quota_reached', quota: 5 },
];
const base = { standing: 'live' as ListingStanding, isOwn: false, isRevealed: false, contact: CAN };
const label = (over: Partial<Parameters<typeof stickyAction>[0]>) => {
  const action = stickyAction({ ...base, ...over });
  return action.kind === 'none' ? null : action.label;
};

test('a live home offers the number', () => {
  assert.deepEqual(stickyAction(base), { kind: 'reveal', label: 'Reveal number', isBusy: false });
  assert.deepEqual(stickyAction({ ...base, contact: { kind: 'loading' } }), {
    kind: 'reveal',
    label: 'Reveal number',
    isBusy: true,
  });
  // The sheet behind it says the check failed and retries.
  assert.equal(label({ contact: { kind: 'unavailable' } }), 'Reveal number');
});

test('signed out, none left, refused and revealed each say what the tap does', () => {
  assert.equal(label({ contact: { kind: 'signed_out' } }), 'Contact owner');
  // Some owners pay for the buyer, and only the server knows: the tap still asks.
  assert.equal(label({ contact: { kind: 'quota_reached', quota: 5 } }), 'Try this number');
  assert.equal(label({ errorCode: 'OWNER_PREFERS_NO_AGENTS' }), 'See similar homes');
  assert.equal(label({ errorCode: 'REVEAL_QUOTA_REACHED' }), 'Reveal number');
  assert.equal(label({ isRevealed: true }), 'Call');
});

test('your own listing has no action, whatever its state', () => {
  for (const standing of ['live', 'sold', 'gone'] as const) {
    assert.deepEqual(stickyAction({ ...base, isOwn: true, standing }), { kind: 'none' });
  }
});

test('a home off the market never offers its number, whoever is looking', () => {
  for (const standing of ['sold', 'rented', 'paused', 'expired', 'gone'] as const) {
    for (const contact of CONTACTS) {
      for (const errorCode of [undefined, 'OWNER_PREFERS_NO_AGENTS']) {
        assert.deepEqual(stickyAction({ ...base, standing, contact, errorCode }), {
          kind: 'search',
          label: 'Search homes',
        });
      }
    }
  }
});

test('a number already given can still be called after the home leaves the market', () => {
  assert.equal(label({ standing: 'sold', isRevealed: true }), 'Call');
});

test('a listing that is not available reads sold or rented by what it was for', () => {
  assert.equal(listingStanding({ isAvailable: true, purpose: 'sale' }), 'live');
  assert.equal(listingStanding({ isAvailable: false, purpose: 'sale' }), 'sold');
  assert.equal(listingStanding({ isAvailable: false, purpose: 'rent' }), 'rented');
});

test('"Contact owner" on the photos opens the sheet whenever it has something to say', () => {
  const opens = (over: Partial<Parameters<typeof stickyAction>[0]>) =>
    canOpenContact(stickyAction({ ...base, ...over }));
  assert.equal(opens({}), true);
  assert.equal(opens({ contact: { kind: 'signed_out' } }), true);
  assert.equal(opens({ contact: { kind: 'quota_reached', quota: 5 } }), true);
  // Already revealed: the sheet shows the number. Refused: it says why.
  assert.equal(opens({ isRevealed: true }), true);
  assert.equal(opens({ errorCode: 'OWNER_PREFERS_NO_AGENTS' }), true);
  // Still checking the allowance: it waits.
  assert.equal(opens({ contact: { kind: 'loading' } }), false);
  assert.equal(opens({ isOwn: true }), false);
  assert.equal(opens({ standing: 'sold' }), false);
});

test('an owner check that failed offers to try again, never the number', () => {
  for (const contact of CONTACTS) {
    const choice = stickyAction({ ...base, contact, isOwnerUnknown: true });
    assert.deepEqual(choice, { kind: 'check_owner', label: 'Try again' });
    assert.equal(canOpenContact(choice), false);
  }
  // A number already given and a home off the market read as before.
  assert.equal(label({ isOwnerUnknown: true, isRevealed: true }), 'Call');
  assert.equal(label({ isOwnerUnknown: true, standing: 'sold' }), 'Search homes');
});
