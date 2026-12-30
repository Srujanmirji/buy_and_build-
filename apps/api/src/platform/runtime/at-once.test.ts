import assert from 'node:assert/strict';
import test from 'node:test';

import { limitAtOnce } from './at-once.js';

test('two run, the next waits its turn, one too many is refused, and a failure frees a place', async () => {
  const run = limitAtOnce(2, 2);
  const started: number[] = [];
  const finishers: ((error?: Error) => void)[] = [];
  const task = (id: number) =>
    run(
      () =>
        new Promise<number>((resolve, reject) => {
          started.push(id);
          finishers[id] = (error) => (error ? reject(error) : resolve(id));
        }),
    );
  const turn = () => new Promise((resolve) => setImmediate(resolve));

  const answers = [task(0), task(1), task(2), task(3)];
  await assert.rejects(task(4), { statusCode: 503, code: 'UPLOADS_BUSY' });
  await turn();
  assert.deepEqual(started, [0, 1]);

  const failed = assert.rejects(answers[0]!, /broken file/);
  finishers[0]!(new Error('broken file'));
  await failed;
  await turn();
  assert.deepEqual(started, [0, 1, 2]);

  finishers[1]!();
  await turn();
  finishers[2]!();
  finishers[3]!();
  assert.deepEqual(await Promise.all(answers.slice(1)), [1, 2, 3]);

  // Everything has been given back.
  const later = [task(5), task(6)];
  await turn();
  assert.deepEqual(started.slice(4), [5, 6]);
  finishers[5]!();
  finishers[6]!();
  await Promise.all(later);
});
