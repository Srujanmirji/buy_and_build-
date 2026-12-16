import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseConfigProblem } from './configCheck.ts';

const good = {
  isDev: false,
  apiBaseUrl: 'https://api.example.test',
  assetBaseUrl: 'https://www.example.test',
};

test('a release build with both real addresses is fine', () => {
  assert.equal(releaseConfigProblem(good), null);
});

test('a development build may use localhost and no website address', () => {
  assert.equal(
    releaseConfigProblem({ isDev: true, apiBaseUrl: 'http://localhost:4000', assetBaseUrl: '' }),
    null,
  );
});

test('a release build refuses a missing or local API address, and names the variable', () => {
  for (const apiBaseUrl of [
    '',
    '   ',
    'http://localhost:4000',
    'http://localhost',
    'https://LOCALHOST/api',
    'http://127.0.0.1:4000',
  ]) {
    assert.match(
      releaseConfigProblem({ ...good, apiBaseUrl }) ?? '',
      /EXPO_PUBLIC_API_BASE_URL/,
      apiBaseUrl,
    );
  }
});

test('a release build refuses a missing or local website address, and names the variable', () => {
  for (const assetBaseUrl of ['', 'http://localhost:5173', 'http://127.0.0.1:5173/']) {
    assert.match(
      releaseConfigProblem({ ...good, assetBaseUrl }) ?? '',
      /EXPO_PUBLIC_ASSET_BASE_URL/,
      assetBaseUrl,
    );
  }
});

test('a host that only starts with "localhost" is not local', () => {
  assert.equal(
    releaseConfigProblem({ ...good, apiBaseUrl: 'https://localhost.example.test' }),
    null,
  );
});
