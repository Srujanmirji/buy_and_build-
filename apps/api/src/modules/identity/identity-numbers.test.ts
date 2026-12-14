import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';

import { maskPan, openPan, sealPan } from './identity-numbers.js';

const env = { IDENTITY_NUMBER_KEY: randomBytes(32).toString('base64') };

test('a PAN is sealed for its context, with only its last four kept in the clear', () => {
  const { panEnc, panLast4 } = sealPan('ABCDE1234F', 'seller_application:u1', env);

  assert.equal(panLast4, '234F');
  assert.ok(!panEnc.includes('ABCDE'));
  assert.equal(openPan(panEnc, 'seller_application:u1', env), 'ABCDE1234F');
  assert.throws(() => openPan(panEnc, 'agent_application:u1', env));
});

test('without the key, sealing is refused as unavailable rather than storing it plain', () => {
  assert.throws(() => sealPan('ABCDE1234F', 'c', {}), { code: 'IDENTITY_NUMBERS_UNAVAILABLE' });
});

test('a masked PAN shows the last four only, and cannot pass for a real one', () => {
  assert.equal(maskPan('234F'), '••••••234F');
  assert.doesNotMatch(maskPan('234F'), /^[A-Z]{5}[0-9]{4}[A-Z]$/);
});
