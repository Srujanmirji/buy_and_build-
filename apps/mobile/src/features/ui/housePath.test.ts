import assert from 'node:assert/strict';
import { test } from 'node:test';
import { housePath } from './housePath.ts';

test('the message panel matches the drawn path (BrandNoResults)', () => {
  assert.equal(
    housePath(372, 420, 92, 9),
    'M0 420 L0 101 Q0 92 10 87.1 L177 4.5 Q186 0 195 4.5 L362 87.1 Q372 92 372 101 L372 420 Z',
  );
});

test('a section tab has the drawn corners (BrandHome, less its 21, 1 offset)', () => {
  assert.equal(
    housePath(118, 117, 30, 9),
    'M0 117 L0 39 Q0 30 10 24.9 L50 4.6 Q59 0 68 4.6 L108 24.9 Q118 30 118 39 L118 117 Z',
  );
});

test('the photo tab has its smaller drawn corners (BrandProperty)', () => {
  assert.equal(
    housePath(128, 54, 32, 6),
    'M0 54 L0 38 Q0 32 7 28.5 L58 3 Q64 0 70 3 L121 28.5 Q128 32 128 38 L128 54 Z',
  );
});

test('a step house has sharp corners (BrandPostBasics)', () => {
  assert.equal(housePath(48, 31, 11, 0), 'M0 31 L0 11 L24 0 L48 11 L48 31 Z');
});

test('a bigger house keeps the same corners and only the roof grows', () => {
  const corners = (path: string) => path.match(/Q0 \S+ (\S+) /)?.[1];
  assert.equal(corners(housePath(200, 300, 50, 9)), '10');
  assert.equal(corners(housePath(400, 900, 100, 9)), '10');
});

test('a house too small for its corners never draws outside its box', () => {
  for (const [width, height] of [[0, 0], [12, 8], [10, 100]] as const) {
    const numbers = housePath(width, height, 30, 9).match(/-?[\d.]+/g)?.map(Number) ?? [];
    for (const n of numbers) assert.ok(n >= 0 && n <= Math.max(width, height), `${n} in ${width}x${height}`);
  }
});
