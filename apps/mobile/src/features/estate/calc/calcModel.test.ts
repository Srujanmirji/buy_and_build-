import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  affordabilityWords,
  lendingNote,
  loanFigures,
  loanFromPrice,
  paiseParam,
  rateLimit,
  rateWords,
  typedPaise,
  typedRate,
  typedYears,
  yearsLimit,
} from './calcModel.ts';

const LAKH = 100_000 * 100;

test('a price from the address is a whole positive number of paise, or nothing', () => {
  assert.equal(paiseParam('1850000000'), 1_850_000_000);
  for (const bad of [
    undefined,
    '',
    '0',
    '-5',
    '1.5',
    '1e9',
    'abc',
    '99999999999999999',
    ['1', '2'],
  ]) {
    assert.equal(paiseParam(bad), null, String(bad));
  }
});

test('rupees typed are integer paise', () => {
  assert.equal(typedPaise('13875000'), 1_387_500_000);
  assert.equal(typedPaise(''), 0);
});

test('a rate or a tenure outside any home loan works nothing out', () => {
  assert.equal(typedRate('8.5'), 8.5);
  assert.equal(typedRate('0'), 0);
  assert.equal(typedRate(''), null);
  assert.equal(typedRate('.'), null);
  assert.equal(typedRate('85'), null);
  assert.equal(typedYears('20'), 20);
  assert.equal(typedYears('0'), null);
  assert.equal(typedYears('9999999'), null);
});

test('the loan page starts from what a bank may lend and says which limit', () => {
  assert.equal(loanFromPrice(185 * LAKH), '13875000');
  assert.equal(
    lendingNote(185 * LAKH),
    '75% of the price, the most a bank may lend on a home above ₹75 L.',
  );
  assert.equal(
    lendingNote(54 * LAKH),
    '80% of the price, the most a bank may lend on a home above ₹30 L and up to ₹75 L.',
  );
  assert.equal(
    lendingNote(25 * LAKH),
    '90% of the price, the most a bank may lend on a home up to ₹30 L.',
  );
});

test('monthly payment, months and total interest', () => {
  assert.deepEqual(loanFigures(13_875_000 * 100, 8.5, 20), {
    emiPaise: 120_410 * 100,
    months: 240,
    interestPaise: 15_023_400 * 100,
  });
  assert.equal(loanFigures(0, 8.5, 20), null);
  assert.equal(loanFigures(LAKH, null, 20), null);
  assert.equal(loanFigures(LAKH, 8.5, null), null);
});

test('what an income can carry, in words', () => {
  assert.deepEqual(affordabilityWords(100_000 * 100, 0, 8.5, 20), {
    amount: '₹76,83,000',
    line: 'A loan of ₹57,61,542, at ₹50,000 a month.',
  });
  assert.equal(affordabilityWords(0, 0, 8.5, 20).line, 'Enter your take-home pay.');
  assert.equal(
    affordabilityWords(50_000 * 100, 40_000 * 100, 8.5, 20).line,
    'Your current EMIs already use the usual limit.',
  );
  assert.equal(affordabilityWords(100_000 * 100, 0, null, 20).line, 'Enter a rate and a tenure.');
});

test('price per square foot, only with both', () => {
  assert.equal(rateWords(75 * LAKH, '1200'), '₹6,250');
  assert.equal(rateWords(75 * LAKH, ''), null);
  assert.equal(rateWords(0, '1200'), null);
});

test('a figure past the limit says what the limit is', () => {
  assert.equal(yearsLimit('45'), 'Tenure can be up to 40 years.');
  assert.equal(rateLimit('40'), 'Rate can be up to 36%.');
  for (const fine of ['', '.', '20', '36']) assert.equal(rateLimit(fine), null);
  for (const fine of ['', '0', '40']) assert.equal(yearsLimit(fine), null);
});
