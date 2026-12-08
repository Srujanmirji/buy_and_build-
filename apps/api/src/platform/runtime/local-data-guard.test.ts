import assert from 'node:assert/strict';
import test from 'node:test';

import { assertLocalData } from './local-data-guard.js';

test('a laptop may use a local database and nothing remote', () => {
  assert.doesNotThrow(() => assertLocalData('database', 'localhost', {}));
  assert.doesNotThrow(() => assertLocalData('database', '127.0.0.1', {}));
  assert.throws(
    () => assertLocalData('database', 'yamabiko.proxy.rlwy.net', {}),
    /ALLOW_REMOTE_DATA/,
  );
  assert.throws(() => assertLocalData('bucket', 'buybuild-files', {}), /remote bucket/);
});

test('a remote host or bucket is reachable only when named exactly', () => {
  const env = { ALLOW_REMOTE_DATA: 'staging.proxy.rlwy.net, bnb-dev-files' };
  assert.doesNotThrow(() => assertLocalData('database', 'staging.proxy.rlwy.net', env));
  assert.doesNotThrow(() => assertLocalData('bucket', 'bnb-dev-files', env));
  assert.throws(() => assertLocalData('database', 'prod.proxy.rlwy.net', env));
  assert.throws(() => assertLocalData('bucket', 'buybuild-files', env));
});

test('on Railway each environment owns its data, so nothing is refused', () => {
  const env = { RAILWAY_ENVIRONMENT: 'production' };
  assert.doesNotThrow(() => assertLocalData('database', 'postgres.railway.internal', env));
  assert.doesNotThrow(() => assertLocalData('bucket', 'buybuild-files', env));
});
