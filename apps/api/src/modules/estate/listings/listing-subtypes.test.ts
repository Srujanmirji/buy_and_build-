import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PROPERTY_SUBTYPES } from './listings.service.js';

test('each sub-type belongs to one kind of property, as the post form offers them', () => {
  assert.deepEqual(PROPERTY_SUBTYPES.commercial_office, ['ready_to_move', 'bare_shell', 'co_working']);
  assert.ok(PROPERTY_SUBTYPES.warehouse?.includes('cold_storage'));
  assert.equal(PROPERTY_SUBTYPES.apartment, undefined);
});

test('a plot can be residential, and an industrial property a building or a shed', () => {
  assert.ok(PROPERTY_SUBTYPES.plot?.includes('residential'));
  assert.ok(PROPERTY_SUBTYPES.industrial?.includes('industrial_building'));
  assert.ok(PROPERTY_SUBTYPES.industrial?.includes('industrial_shed'));
});
