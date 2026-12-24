import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listingActionOptions } from './listingActionOptions.ts';

const setup = () => {
  const asked: string[] = [];
  const release: Record<string, () => void> = {};
  let done = 0;
  const options = listingActionOptions(
    {
      invalidateQueries: (filters) => {
        const key = String(filters?.queryKey?.[0]);
        asked.push(key);
        return new Promise<void>((resolve) => (release[key] = resolve));
      },
    },
    () => (done += 1),
  );
  return { options, asked, release, doneCount: () => done };
};

test('the sheets close as soon as the server answers, before any reread', () => {
  const { options, asked, doneCount } = setup();
  options.onSuccess();
  assert.equal(doneCount(), 1);
  assert.deepEqual(asked, []);
});

test('the action stays busy until my listings are reread, and no longer', async () => {
  const { options, asked, release } = setup();
  let isSettled = false;
  const settled = options.onSettled().then(() => (isSettled = true));
  assert.deepEqual([...asked].sort(), ['listing', 'listings', 'my-listings']);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(isSettled, false);
  // Search and the public page are still out: the card does not wait for them.
  release['my-listings']?.();
  await settled;
  assert.equal(isSettled, true);
});
