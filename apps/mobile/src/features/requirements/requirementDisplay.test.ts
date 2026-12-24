import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetText, postedOn, requirementLine, requirementRows, requirementTitle } from './requirementDisplay.ts';

const facts = {
  intent: 'rent' as const,
  propertyTypes: ['apartment' as const],
  city: 'Pune',
  localities: ['Baner', 'Aundh'],
  bedrooms: [3, 1],
  furnishing: ['semi_furnished' as const],
};

test('the title says buy or rent, the kinds and the city', () => {
  assert.equal(requirementTitle(facts), 'Flat to rent in Pune');
  assert.equal(requirementTitle({ ...facts, intent: 'buy' }), 'Flat to buy in Pune');
  assert.equal(requirementTitle({ ...facts, propertyTypes: ['apartment', 'villa'] }), 'Flat or villa to rent in Pune');
  assert.equal(
    requirementTitle({ ...facts, propertyTypes: ['independent_house', 'pg', 'plot'] }),
    'Independent house, PG or plot to rent in Pune',
  );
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
  assert.equal(rows.find((row) => row.label === 'Area')?.value, '900 sq ft and above');
  assert.deepEqual(requirementRows({ ...facts, localities: [], bedrooms: [], furnishing: [] }), []);
});

test('an area given both ways reads as one range', () => {
  const rows = requirementRows({ ...facts, areaMinSqft: 1200, areaMaxSqft: 2400 });
  assert.equal(rows.find((row) => row.label === 'Area')?.value, '1,200 to 2,400 sq ft');
});

test('one line keeps the order asked for and leaves out what was not answered', () => {
  assert.equal(requirementLine(facts, ['Bedrooms', 'Possession', 'Localities']), '1 BHK, 3 BHK · Baner, Aundh');
});

test('posted today says so, and older posts give the date', () => {
  const now = new Date(2026, 11, 24, 9);
  assert.equal(postedOn(new Date(2026, 11, 24, 1).toISOString(), now), 'today');
  assert.equal(postedOn(new Date(2026, 11, 12).toISOString(), now), '12 December');
});
