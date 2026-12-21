import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inSizeOrder } from './size-order.ts';

test('millilitres come before litres, and grams before kilos', () => {
  assert.deepEqual(inSizeOrder(['1 L', '4 L', '10 L', '20 L', '200 ml', '500 ml']), ['200 ml', '500 ml', '1 L', '4 L', '10 L', '20 L']);
  assert.deepEqual(inSizeOrder(['3.6 L', '9 L', '18 L', '900 ml']), ['900 ml', '3.6 L', '9 L', '18 L']);
  assert.deepEqual(inSizeOrder(['1 kg', '25 kg', '500 g']), ['500 g', '1 kg', '25 kg']);
});

test('lengths and inch fractions are read by their real size', () => {
  assert.deepEqual(inSizeOrder(['1 m', '30 cm', '600 mm']), ['30 cm', '600 mm', '1 m']);
  assert.deepEqual(inSizeOrder(['1 inch', '1 1/2 inch', '1/2 inch', '3/4 inch']), ['1/2 inch', '3/4 inch', '1 inch', '1 1/2 inch']);
});

test('colours, grades and mixed lists keep the order they came in', () => {
  assert.deepEqual(inSizeOrder(['White', 'Black']), ['White', 'Black']);
  assert.deepEqual(inSizeOrder(['Fe 550', 'Fe 500']), ['Fe 550', 'Fe 500']);
  assert.deepEqual(inSizeOrder(['20 L', '1 kg', '200 ml']), ['20 L', '1 kg', '200 ml']);
  assert.deepEqual(inSizeOrder([]), []);
});

test('sizes that start the same keep their order', () => {
  assert.deepEqual(inSizeOrder(['8 mm x 40 mm', '8 mm x 60 mm', '6 mm x 40 mm']), ['6 mm x 40 mm', '8 mm x 40 mm', '8 mm x 60 mm']);
});
