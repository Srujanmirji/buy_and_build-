import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  affordability,
  estimateEmi,
  loanForEmiPaise,
  loanToValue,
  monthlyEmiPaise,
  ratePerSqftRupees,
} from './loan.ts';

// Reference figures were worked out from the amortisation formula, not by this code.
const RUPEE = 100;
const LAKH = 100_000 * RUPEE;

test('lends what the RBI allows at each price band', () => {
  assert.equal(loanToValue(30 * LAKH), 0.9);
  assert.equal(loanToValue(54 * LAKH), 0.8);
  assert.equal(loanToValue(75 * LAKH), 0.8);
  assert.equal(loanToValue(78 * LAKH), 0.75);
});

test('the estimate for a home for sale, and none for what a home loan does not finance', () => {
  assert.deepEqual(estimateEmi(185 * LAKH, 'villa'), {
    emiPaise: 1_20_410 * RUPEE,
    loanPaise: 1_38_75_000 * RUPEE,
    loanToValue: 0.75,
  });
  assert.equal(estimateEmi(54 * LAKH, 'apartment')?.emiPaise, 37_490 * RUPEE);
  assert.equal(estimateEmi(78 * LAKH, 'plot'), null);
  assert.equal(estimateEmi(null, 'apartment'), null);
});

test('the textbook EMI, a zero rate, and nothing for nothing', () => {
  assert.equal(monthlyEmiPaise(50 * LAKH, 8.5, 20), 43_391 * RUPEE);
  assert.equal(monthlyEmiPaise(12 * LAKH, 0, 10), 10_000 * RUPEE);
  assert.equal(monthlyEmiPaise(0, 8.5, 20), 0);
  assert.equal(monthlyEmiPaise(10 * LAKH, 8.5, 0), 0);
  assert.ok(
    Math.abs(loanForEmiPaise(monthlyEmiPaise(50 * LAKH, 8.5, 20), 8.5, 20) - 50 * LAKH) <
      50 * RUPEE,
  );
});

test('what an income can carry', () => {
  assert.deepEqual(affordability(1 * LAKH, 0, 8.5, 20), {
    emiPaise: 50_000 * RUPEE,
    loanPaise: 57_61_542 * RUPEE,
    pricePaise: 76_83_000 * RUPEE,
  });
  assert.equal(affordability(1 * LAKH, 10_000 * RUPEE, 8.5, 20).emiPaise, 40_000 * RUPEE);
  assert.deepEqual(affordability(50_000 * RUPEE, 40_000 * RUPEE, 8.5, 20), {
    emiPaise: 0,
    loanPaise: 0,
    pricePaise: 0,
  });
});

test('a rate per square foot only for a real area', () => {
  assert.equal(ratePerSqftRupees(100 * LAKH, 1250), 8000);
  assert.equal(ratePerSqftRupees(50 * LAKH, 0), null);
});
