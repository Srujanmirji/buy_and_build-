import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plotBox } from './plotBox.ts';

test('a plot is drawn to its own shape, wide ones included', () => {
  const ratio = (breadthFt: number, lengthFt: number) => {
    const { width, height } = plotBox(breadthFt / lengthFt);
    return width / height;
  };
  assert.equal(ratio(40, 60), 40 / 60);
  assert.equal(ratio(40, 40), 1);
  assert.equal(ratio(60, 40), 60 / 40);
});

test('every plot stands on the road, and even the widest has room for its area', () => {
  for (const ratio of [0.2, 2 / 3, 1.5, 8]) {
    const box = plotBox(ratio);
    assert.equal(box.y + box.height, 344);
    assert.ok(box.height >= 88 && box.height <= 216 && box.width >= 96 && box.width <= 144);
  }
});
