import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPaise, parseRupeesToPaise } from './money.ts';

test('paise become rupees', () => {
  assert.equal(formatPaise(38000), '₹380');
  assert.equal(formatPaise(0), '₹0');
});

test('grouping is Indian, not western', () => {
  assert.equal(formatPaise(100_000_00), '₹1,00,000');
  assert.equal(formatPaise(1_000_000_00), '₹10,00,000');
  assert.equal(formatPaise(123_456_789), '₹12,34,567.89');
});

test('paise show only when there are any', () => {
  assert.equal(formatPaise(38050), '₹380.50');
  assert.equal(formatPaise(99), '₹0.99');
  assert.equal(formatPaise(38000), '₹380');
});

test('a credit is not mistaken for a charge', () => {
  assert.equal(formatPaise(-38000), '-₹380');
});

test('a price typed by a person becomes integer paise', () => {
  assert.equal(parseRupeesToPaise('4500000'), 450_000_000);
  assert.equal(parseRupeesToPaise('45,00,000'), 450_000_000);
  assert.equal(parseRupeesToPaise('₹45,00,000'), 450_000_000);
  assert.equal(parseRupeesToPaise(' 4500 '), 450_000);
});

test('paise survive the multiply that floating point would spoil', () => {
  assert.equal(parseRupeesToPaise('4500.50'), 450_050);
  assert.equal(parseRupeesToPaise('0.07'), 7);
});

test('what is not a price is refused, rather than quietly becoming one', () => {
  for (const text of ['', 'free', '12.345', '-500', 'abc', '0', '0.00', '1e5']) {
    assert.equal(parseRupeesToPaise(text), null, text);
  }
});
