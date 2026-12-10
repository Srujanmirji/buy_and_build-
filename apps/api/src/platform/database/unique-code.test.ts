import assert from 'node:assert/strict';
import test from 'node:test';

import { withFreshCode, yearCode } from './unique-code.js';

test('a code is the prefix, the year and six digits', () => {
  for (let i = 0; i < 200; i += 1) {
    const code = yearCode('BNB', new Date('2026-06-01T00:00:00Z'));
    assert.match(code, /^BNB-2026-\d{6}$/);
    const n = Number(code.slice(-6));
    assert.ok(n >= 100_000 && n <= 999_999, code);
  }
});

test('a taken code is retried with a different one until a row comes back', async () => {
  const tried: string[] = [];
  const row = await withFreshCode('SRV', async (code) => {
    tried.push(code);
    return tried.length < 3 ? undefined : { code };
  });
  assert.equal(tried.length, 3);
  // A retry that reused the taken code would clash every time.
  assert.equal(new Set(tried).size, tried.length);
  assert.deepEqual(row, { code: tried[2] });
  for (const code of tried) assert.match(code, /^SRV-\d{4}-\d{6}$/);
});

test('it gives up after five taken codes instead of looping forever', async () => {
  let calls = 0;
  await assert.rejects(
    withFreshCode('PROP', async () => {
      calls += 1;
      return undefined;
    }),
    /No free PROP code after 5 tries/,
  );
  assert.equal(calls, 5);
});

test('any other failure is not retried', async () => {
  let calls = 0;
  await assert.rejects(
    withFreshCode('BNB', async () => {
      calls += 1;
      throw new Error('check constraint');
    }),
    /check constraint/,
  );
  assert.equal(calls, 1);
});
