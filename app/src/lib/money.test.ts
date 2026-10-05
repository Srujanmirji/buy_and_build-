import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPaise, formatPropertyPrice, formatSqft, parseRupeesToPaise } from './money.ts';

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

test('a property price is quoted in crore and lakh, the way listings write it', () => {
  // Prices from the eight listings live in production today.
  assert.equal(formatPropertyPrice(8_800_000_000), '₹8.8 Cr');
  assert.equal(formatPropertyPrice(6_000_000_000), '₹6 Cr');
  assert.equal(formatPropertyPrice(100_000_000), '₹10 L');
  assert.equal(formatPropertyPrice(8_500_000_00), '₹85 L');
});

test('a price under a lakh is written in full, not as a fraction of one', () => {
  // ₹0.85 L is how nobody has ever quoted a monthly rent.
  assert.equal(formatPropertyPrice(2_500_000), '₹25,000');
});

test('a price just under a crore is a crore, not a hundred lakh', () => {
  // Rounding after picking the unit turns ₹99,99,999 into "₹100 L".
  assert.equal(formatPropertyPrice(999_999_900), '₹1 Cr');
});

test('area is grouped the Indian way', () => {
  assert.equal(formatSqft(1200), '1,200 sq ft');
  assert.equal(formatSqft(125000), '1,25,000 sq ft');
});
