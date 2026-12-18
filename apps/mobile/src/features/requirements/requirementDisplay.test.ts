import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetText, requirementRows, requirementTitle } from './requirementDisplay.ts';

const facts = {
  intent: 'rent' as const,
  propertyTypes: ['apartment' as const],
  city: 'Pune',
  localities: ['Baner', 'Aundh'],
  bedrooms: [3, 1],
  furnishing: ['semi_furnished' as const],
};

test('the title says buy or rent, the kinds and the city', () => {
  assert.equal(requirementTitle(facts), 'Rent · Flat / Apartment in Pune');
  assert.equal(requirementTitle({ ...facts, intent: 'buy' }), 'Buy · Flat / Apartment in Pune');
});

test('budgets read as a range, a ceiling or a floor, and rent says a month', () => {
  assert.equal(budgetText(undefined, undefined, false), null);
  assert.equal(budgetText(undefined, 5_000_000_00, false), 'Up to ₹50 L');
  assert.equal(budgetText(2_500_000_000, undefined, false), '₹2.5 Cr and above');
  assert.equal(budgetText(10_000_00, 25_000_00, true), '₹10,000 – ₹25,000 a month');
});

test('only the answers given become rows', () => {
  const rows = requirementRows({ ...facts, budgetMaxPaise: 25_000_00, areaMinSqft: 900 });
  assert.deepEqual(
    rows.map((row) => row.label),
    ['Localities', 'Budget', 'Area', 'Bedrooms', 'Furnishing'],
  );
  assert.equal(rows.find((row) => row.label === 'Bedrooms')?.value, '1 BHK, 3 BHK');
  assert.equal(rows.find((row) => row.label === 'Area')?.value, '900 sq.ft and above');
  assert.deepEqual(requirementRows({ ...facts, localities: [], bedrooms: [], furnishing: [] }), []);
});
