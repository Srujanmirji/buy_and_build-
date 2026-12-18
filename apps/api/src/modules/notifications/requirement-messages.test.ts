import assert from 'node:assert/strict';
import test from 'node:test';

import { requirementResponded } from './requirement-messages.js';

test('a requirement response links to the page that lists the buyer\'s requirements', () => {
  // /account/requirements is not a web route; the list lives at /properties/requirements/mine.
  const n = requirementResponded({ buyerUserId: 'u1', requirementId: 'r1', responderUserId: 'u2', city: 'Hubballi' });
  assert.equal(n.link, '/properties/requirements/mine');
});
