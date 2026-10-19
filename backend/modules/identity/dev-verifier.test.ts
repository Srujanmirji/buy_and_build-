import assert from 'node:assert/strict';
import { test } from 'node:test';

import { verifyDevAccessToken } from './dev-verifier.js';

test('accepts a prefixed E.164 number and returns it', async () => {
  assert.equal(await verifyDevAccessToken('dev:+919845012345'), '+919845012345');
});

test('rejects a token without the dev prefix', async () => {
  // Matters because a real MSG91 access token must never be silently accepted
  // as a phone number if the bypass is left on by mistake.
  await assert.rejects(() => verifyDevAccessToken('257a1b9c4e0f'), /must look like/);
});

test('rejects a malformed number', async () => {
  await assert.rejects(() => verifyDevAccessToken('dev:9845012345'), /E.164/);
  await assert.rejects(() => verifyDevAccessToken('dev:+0845012345'), /E.164/);
  await assert.rejects(() => verifyDevAccessToken('dev:+91'), /E.164/);
  await assert.rejects(() => verifyDevAccessToken("dev:+91' OR 1=1--"), /E.164/);
});
