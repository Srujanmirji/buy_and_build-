import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asSentence,
  askingPrice,
  boardPlaces,
  budgetBarWords,
  budgetText,
  detailsLine,
  postedOn,
  priceLine,
  requirementKind,
  requirementLine,
  requirementRows,
  requirementTitle,
} from './requirementDisplay.ts';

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
  assert.equal(budgetText(10_000_00, 25_000_00, true), '₹10,000 to ₹25,000 a month');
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

test('one line says the details, then where', () => {
  assert.equal(requirementLine(facts), '1 BHK, 3 BHK, semi-furnished in Baner, Aundh');
  assert.equal(requirementLine({ ...facts, bedrooms: [], furnishing: [] }), 'Baner, Aundh');
  assert.equal(requirementLine({ ...facts, localities: [] }), '1 BHK, 3 BHK, semi-furnished');
});

test('details after the first start small, but BHK stays as it is', () => {
  assert.equal(detailsLine({ ...facts, bedrooms: [2], possession: 'ready' }), '2 BHK, semi-furnished, ready to move');
  assert.equal(detailsLine({ ...facts, bedrooms: [] }), 'Semi-furnished');
});

test('a card on the board names the kind, and the city only when the board is not filtered to one', () => {
  assert.equal(requirementKind(facts), 'Flat to rent');
  assert.equal(boardPlaces(facts, false), 'Baner, Aundh');
  assert.equal(boardPlaces(facts, true), 'Baner, Aundh, Pune');
  assert.equal(boardPlaces({ city: 'Pune', localities: [] }, false), 'Pune');
});

test('a budget bar says the range in two lines', () => {
  assert.deepEqual(budgetBarWords(undefined, 5_000_000_00), { top: 'Under', label: '₹50 L' });
  assert.deepEqual(budgetBarWords(5_000_000_00, 10_000_000_00), { top: '₹50 L to', label: '₹1 Cr' });
  assert.deepEqual(budgetBarWords(25_000_000_00, undefined), { top: 'Over', label: '₹2.5 Cr' });
});

test('rent bars write thousands short, so an amount never breaks inside a narrow bar', () => {
  assert.deepEqual(budgetBarWords(undefined, 10_000_00), { top: 'Under', label: '₹10k' });
  assert.deepEqual(budgetBarWords(10_000_00, 25_000_00), { top: '₹10k to', label: '₹25k' });
  assert.deepEqual(budgetBarWords(50_000_00, undefined), { top: 'Over', label: '₹50k' });
});

test('what is being answered says any budget, and a month only for a rent with a figure', () => {
  assert.deepEqual(askingPrice({ intent: 'buy' }), { budget: 'Any budget', isMonthly: false });
  assert.deepEqual(askingPrice({ intent: 'rent' }), { budget: 'Any budget', isMonthly: false });
  assert.deepEqual(askingPrice({ intent: 'rent', budgetMaxPaise: 25_000_00 }), { budget: 'Up to ₹25,000', isMonthly: true });
});

test("a team member's reason ends as a sentence, so the next one does not run on", () => {
  assert.equal(asSentence('Not a genuine request'), 'Not a genuine request.');
  assert.equal(asSentence('Posted twice. '), 'Posted twice.');
  assert.equal(asSentence('Is this real?'), 'Is this real?');
  assert.equal(asSentence('Spam!'), 'Spam!');
});

test('posted today says so, and older posts give the date', () => {
  const now = new Date(2026, 11, 24, 9);
  assert.equal(postedOn(new Date(2026, 11, 24, 1).toISOString(), now), 'today');
  assert.equal(postedOn(new Date(2026, 11, 12).toISOString(), now), '12 December');
});

test('the price line says a month for a rent with a budget, and nothing more otherwise', () => {
  assert.equal(priceLine({ intent: 'rent', budgetMaxPaise: 25_000_00 }), 'Up to ₹25,000 a month');
  assert.equal(priceLine({ intent: 'buy', budgetMaxPaise: 5_000_000_00 }), 'Up to ₹50 L');
  assert.equal(priceLine({ intent: 'rent' }), 'Any budget');
});
