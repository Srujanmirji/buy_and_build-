import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatArea,
  formatINR,
  formatINRRange,
  formatPhone,
  formatPropertyPrice,
  mobileDigits,
  normaliseCode,
  parseRupeesToPaise,
} from './formatters.ts';

test('paise become rupees', () => {
  assert.equal(formatINR(38000), '₹380');
  assert.equal(formatINR(0), '₹0');
});

test('a price range prints both ends, or one when they are equal', () => {
  assert.equal(formatINRRange({ lowPaise: 36000, highPaise: 40000 }), '₹360 – ₹400');
  assert.equal(formatINRRange({ lowPaise: 230000, highPaise: 260000 }), '₹2,300 – ₹2,600');
  assert.equal(formatINRRange({ lowPaise: 40000, highPaise: 40000 }), '₹400');
});

test('grouping is Indian, not western', () => {
  assert.equal(formatINR(100_000_00), '₹1,00,000');
  assert.equal(formatINR(1_000_000_00), '₹10,00,000');
  assert.equal(formatINR(123_456_789), '₹12,34,567.89');
});

test('paise show only when there are any', () => {
  assert.equal(formatINR(38050), '₹380.50');
  assert.equal(formatINR(99), '₹0.99');
  assert.equal(formatINR(38005), '₹380.05');
});

test('a credit is not mistaken for a charge', () => {
  assert.equal(formatINR(-38000), '-₹380');
});

test('matches Intl en-IN wherever the engine has the locale', () => {
  const intl = (paise: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
    }).format(paise / 100);
  for (const paise of [0, 99, 38000, 38050, 4_500_000, 123_456_789, 7_500_000_000, -38000]) {
    assert.equal(formatINR(paise), intl(paise), String(paise));
  }
});

test('property prices read as crore and lakh', () => {
  assert.equal(formatPropertyPrice(7_500_000_000), '₹7.5 Cr');
  assert.equal(formatPropertyPrice(10_000_000_000), '₹10 Cr');
  assert.equal(formatPropertyPrice(85_000_000), '₹8.5 L');
  assert.equal(formatPropertyPrice(30_000_000_000), '₹30 Cr');
  assert.equal(formatPropertyPrice(4_500_000), '₹45,000');
});

test('a price just under a crore is a crore, not a hundred lakh', () => {
  assert.equal(formatPropertyPrice(999_999_900), '₹1 Cr');
  assert.equal(formatPropertyPrice(9_999_950_00), '₹1 Cr');
});

test('area groups the Indian way', () => {
  assert.equal(formatArea(145000), '1,45,000 sq.ft');
  assert.equal(formatArea(950), '950 sq.ft');
});

test('a ten-digit number gets the country code, anything else is left alone', () => {
  assert.equal(formatPhone('9845012345'), '+91 98450 12345');
  assert.equal(formatPhone('+919845012345'), '+91 98450 12345');
  assert.equal(formatPhone('080-1234'), '080-1234');
});

test('referral codes ignore case and stray spaces', () => {
  assert.equal(normaliseCode('  bnblive1 '), 'BNBLIVE1');
});

test('a price typed by a person becomes integer paise', () => {
  assert.equal(parseRupeesToPaise('4500000'), 450_000_000);
  assert.equal(parseRupeesToPaise('45,00,000'), 450_000_000);
  assert.equal(parseRupeesToPaise('₹45,00,000'), 450_000_000);
  assert.equal(parseRupeesToPaise(' 4500 '), 450_000);
  assert.equal(parseRupeesToPaise('4500.50'), 450_050);
  assert.equal(parseRupeesToPaise('0.07'), 7);
});

test('what is not a price is refused, rather than quietly becoming one', () => {
  for (const text of ['', 'free', '12.345', '-500', 'abc', '0', '0.00', '1e5']) {
    assert.equal(parseRupeesToPaise(text), null, text);
  }
});

test('a mobile number loses a pasted country code or leading zero, and nothing else', () => {
  assert.equal(mobileDigits('919000000001'), '9000000001');
  assert.equal(mobileDigits('+91 90000 00001'), '9000000001');
  assert.equal(mobileDigits('09000000001'), '9000000001');
  // Both prefixes together: ten digits from the front would be 9109000000, a valid number.
  assert.equal(mobileDigits('+91 090000 00001'), '9000000001');
  // Real numbers start with 91 too; an extra digit must not shift the rest.
  assert.equal(mobileDigits('9190000000'), '9190000000');
  assert.equal(mobileDigits('91900000001'), '9190000000');
  assert.equal(mobileDigits('90000'), '90000');
});
