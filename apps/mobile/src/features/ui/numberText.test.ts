import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanNumber, fitNumberSize, groupIndian } from './numberText.ts';

test('amounts are grouped the Indian way', () => {
  const pairs = [
    ['', ''],
    ['999', '999'],
    ['1000', '1,000'],
    ['100000', '1,00,000'],
    ['18500000', '1,85,00,000'],
  ] as const;
  for (const [raw, shown] of pairs) assert.equal(groupIndian(raw), shown);
  assert.equal(groupIndian('12500.75'), '12,500.75');
  assert.equal(groupIndian('12500.'), '12,500.');
});

test('grouping then cleaning gives the same number back', () => {
  for (const raw of ['0', '45', '1850000', '123456789012'])
    assert.equal(cleanNumber(groupIndian(raw), false), raw);
});

test('only digits are kept, and one point where parts are allowed', () => {
  assert.equal(cleanNumber('₹ 1,85,00,000', false), '18500000');
  assert.equal(cleanNumber('1200.5.5', true), '1200.55');
  assert.equal(cleanNumber('.5', true), '.5');
});

test('the drawn amount keeps the full size and longer ones shrink, never below 20', () => {
  assert.equal(fitNumberSize('₹1,85,00,000', 332, 1), 28);
  const longer = fitNumberSize('₹1,85,00,00,000', 200, 1);
  assert.ok(longer < 28 && longer > 20);
  assert.equal(fitNumberSize('₹1,85,00,00,000', 280, 3), 20);
});
