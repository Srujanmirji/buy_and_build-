import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PROPERTY_SUBTYPES } from './listings.service.js';

test('each sub-type belongs to one kind of property, as the post form offers them', () => {
  assert.deepEqual(PROPERTY_SUBTYPES.commercial_office, ['ready_to_move', 'bare_shell', 'co_working']);
  assert.ok(PROPERTY_SUBTYPES.warehouse?.includes('cold_storage'));
  assert.equal(PROPERTY_SUBTYPES.apartment, undefined);
});
