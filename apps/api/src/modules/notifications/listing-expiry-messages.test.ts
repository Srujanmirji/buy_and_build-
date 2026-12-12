import assert from 'node:assert/strict';
import test from 'node:test';

import { listingExpired, listingExpiring } from './listing-expiry-messages.js';
import { prepare } from './notifications.service.js';

const notice = (title: string) => ({
  userId: 'owner-1',
  listingCode: 'PROP-1',
  title,
  confirmedAt: new Date('2026-12-12T00:00:00Z'),
});

test('a long title is cut with an ellipsis, not mid-word with nothing to show it', () => {
  const title = 'Spacious 3 BHK apartment in Whitefield with covered parking and gym';
  const stored = prepare(listingExpiring(notice(title)));

  assert.ok(stored.title.length <= 80);
  assert.match(stored.title, /^Is Spacious 3 BHK .*… still available\?$/);
});

test('an emoji at the cut is never split into a broken character', () => {
  const title = `${'a'.repeat(58)}🏠🏠🏠 near the lake`;
  for (const message of [listingExpiring(notice(title)), listingExpired(notice(title.repeat(3)))]) {
    const stored = prepare(message);
    assert.ok(!/[\uD800-\uDFFF]/.test(stored.title.replace(/\p{Extended_Pictographic}/gu, '')));
    assert.ok(!/[\uD800-\uDFFF]/.test(stored.body.replace(/\p{Extended_Pictographic}/gu, '')));
  }
});

test('a short title is left whole', () => {
  assert.equal(
    prepare(listingExpiring(notice('2 BHK in Vidyanagar'))).title,
    'Is 2 BHK in Vidyanagar still available?',
  );
});
