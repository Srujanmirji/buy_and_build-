import assert from 'node:assert/strict';
import test from 'node:test';

import { shareOf, workerCount } from './workers.js';

test('one process unless WEB_CONCURRENCY asks for more, within reason', () => {
  assert.equal(workerCount({}), 1);
  assert.equal(workerCount({ WEB_CONCURRENCY: '2' }), 2);
  assert.equal(workerCount({ WEB_CONCURRENCY: '0' }), 1);
  assert.equal(workerCount({ WEB_CONCURRENCY: 'lots' }), 1);
  assert.equal(workerCount({ WEB_CONCURRENCY: '500' }), 16);
});

test("each process's share never adds up to more than the replica's allowance", () => {
  for (const workers of [1, 2, 3, 4, 8]) {
    for (const total of [20, 300, 1500]) {
      assert.ok(shareOf(total, workers) * workers <= total + workers - 1, `${total}/${workers}`);
    }
  }
  assert.equal(shareOf(20, 2), 10);
  assert.equal(shareOf(1500, 2), 750);
  assert.equal(shareOf(1, 4), 1);
});
