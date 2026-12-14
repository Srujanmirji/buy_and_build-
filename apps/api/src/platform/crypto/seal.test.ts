import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';

import { readSealKey, seal, unseal } from './seal.js';

const KEY = randomBytes(32);

test('a sealed value opens only with its key and in its own context', () => {
  const sealed = seal(KEY, 'agent_application:u1', 'ABCDE1234F');

  assert.match(sealed, /^v1:/);
  assert.ok(!sealed.includes('ABCDE1234F'));
  assert.equal(unseal(KEY, 'agent_application:u1', sealed), 'ABCDE1234F');
  assert.throws(() => unseal(KEY, 'agent_application:u2', sealed));
  assert.throws(() => unseal(randomBytes(32), 'agent_application:u1', sealed));
});

test('a genuine tag cut short is refused', () => {
  const raw = Buffer.from(seal(KEY, 'c', '').slice(3), 'base64');
  assert.throws(() => unseal(KEY, 'c', `v1:${raw.subarray(0, 16).toString('base64')}`));
});

test('a key is 32 bytes of base64 under the name given; absent is null, wrong is an error naming it', () => {
  assert.equal(readSealKey({}, 'IDENTITY_NUMBER_KEY'), null);
  assert.deepEqual(
    readSealKey({ IDENTITY_NUMBER_KEY: KEY.toString('base64') }, 'IDENTITY_NUMBER_KEY'),
    KEY,
  );
  assert.throws(
    () =>
      readSealKey(
        { IDENTITY_NUMBER_KEY: randomBytes(8).toString('base64') },
        'IDENTITY_NUMBER_KEY',
      ),
    /IDENTITY_NUMBER_KEY/,
  );
});
