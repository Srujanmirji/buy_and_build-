import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  affordabilityWords,
  fitWords,
  lendingNote,
  loanFigures,
  loanFromPrice,
  paiseParam,
  rateLimit,
  rateWords,
  shareAlong,
  stepBy,
  tenureChoices,
  typedPaise,
  typedRate,
  typedYears,
  valueAlong,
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

test('other lengths of loan, with an unusual pick set among them', () => {
  const at20 = tenureChoices(1_480_000_000, 8.5, 20);
  assert.deepEqual(
    at20.map(({ years, isPick }) => [years, isPick]),
    [
      [15, false],
      [20, true],
      [25, false],
    ],
  );
  assert.ok((at20[0]?.emiPaise ?? 0) > (at20[2]?.emiPaise ?? 0));
  assert.deepEqual(
    tenureChoices(1_480_000_000, 8.5, 18).map(({ years }) => years),
    [15, 18, 20, 25],
  );
  assert.deepEqual(tenureChoices(0, 8.5, 20), []);
});

test('a payment fits up to half the income, other loans included', () => {
  assert.equal(fitWords(12_843_800, 0, 0), null);
  assert.deepEqual(fitWords(12_843_800, 0, 26_000_000), {
    isFit: true,
    title: 'Yes, this fits',
    line: 'It takes 49% of your income. Banks usually stop near 50%.',
  });
  assert.equal(fitWords(5_000_000, 0, 10_000_000)?.isFit, true);
  assert.equal(
    fitWords(5_010_000, 0, 10_000_000)?.line,
    'It takes 51% of your income. Banks usually stop near 50%.',
  );
  assert.equal(fitWords(4_000_000, 2_000_000, 10_000_000)?.isFit, false);
});

test('a slider lands on its steps and never leaves its ends', () => {
  assert.equal(valueAlong(0.37, 5, 15, 0.1), 8.7);
  assert.equal(valueAlong(-1, 1, 30, 1), 1);
  assert.equal(valueAlong(2, 1, 30, 1), 30);
  assert.equal(stepBy(8.7, 0.1, 5, 15), 8.8);
  assert.equal(stepBy(1, -1, 1, 30), 1);
  assert.equal(shareAlong(60, 0, 50), 1);
  assert.equal(shareAlong(25, 0, 50), 0.5);
});
