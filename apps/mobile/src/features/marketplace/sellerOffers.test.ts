import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dispatchText,
  optionChoices,
  optionFor,
  pickedSeller,
  sortSellers,
  stockText,
  withGstPaise,
  type StockingSeller,
} from './sellerOffers.ts';

const seller = (id: string, pricePaise: number | undefined, extra: Partial<StockingSeller> = {}): StockingSeller => ({
  id,
  businessName: id,
  inStock: true,
  pricePaise,
  stockQty: null,
  dispatchDays: null,
  ...extra,
});

test('in stock first, then by the sort asked for, an unknown last', () => {
  const sellers = [
    seller('Dear', 40500, { dispatchDays: 1 }),
    seller('Cheap', 36500, { dispatchDays: 4 }),
    seller('None left', 30000, { inStock: false, dispatchDays: 0 }),
    seller('Unsaid', undefined),
  ];

  assert.deepEqual(sortSellers(sellers, 'price_asc').map((each) => each.id), ['Cheap', 'Dear', 'Unsaid', 'None left']);
  assert.deepEqual(sortSellers(sellers, 'price_desc').map((each) => each.id), ['Dear', 'Cheap', 'Unsaid', 'None left']);
  assert.deepEqual(sortSellers(sellers, 'dispatch').map((each) => each.id), ['Dear', 'Cheap', 'Unsaid', 'None left']);
});

test('the cheapest seller who has it is picked until the buyer picks another', () => {
  const sellers = [seller('Dear', 40500), seller('Cheap but out', 30000, { inStock: false }), seller('Cheap', 36500)];

  assert.equal(pickedSeller(sellers, null)?.id, 'Cheap');
  assert.equal(pickedSeller(sellers, 'Dear')?.id, 'Dear');
  assert.equal(pickedSeller([], null), null);
});

test('prices gain their GST; stock and dispatch read as a buyer would say them', () => {
  assert.equal(withGstPaise(36500, 2800), 46720);
  assert.equal(stockText(seller('A', 1, { stockQty: 1000 }), 'bag'), '1,000 bag in stock');
  assert.equal(stockText(seller('A', 1), 'bag'), 'In stock');
  assert.equal(stockText(seller('A', 1, { inStock: false, stockQty: 0 }), 'bag'), 'Out of stock now');
  assert.equal(dispatchText(0), 'Dispatch same day');
  assert.equal(dispatchText(1), 'Dispatch in 1 day');
  assert.equal(dispatchText(3), 'Dispatch in 3 days');
  assert.equal(dispatchText(null), null);
});

test('options: each name with its values, and a choice keeps the others where it can', () => {
  const group = {
    name: 'JSW TMT',
    optionNames: ['Diameter', 'Grade'],
    options: [
      { skuCode: 'a8', values: { Diameter: '8 mm', Grade: 'Fe 550D' } },
      { skuCode: 'a12', values: { Diameter: '12 mm', Grade: 'Fe 550D' } },
      { skuCode: 'b12', values: { Diameter: '12 mm', Grade: 'Fe 500D' } },
    ],
  };

  assert.deepEqual(optionChoices(group), [
    { name: 'Diameter', values: ['8 mm', '12 mm'] },
    { name: 'Grade', values: ['Fe 550D', 'Fe 500D'] },
  ]);
  const onB12 = { Diameter: '12 mm', Grade: 'Fe 500D' };
  assert.equal(optionFor(group, onB12, 'Grade', 'Fe 550D'), 'a12');
  // 8 mm comes only in Fe 550D: the nearest there is.
  assert.equal(optionFor(group, onB12, 'Diameter', '8 mm'), 'a8');
});

test('packs run from millilitres to litres, however the server sent them', () => {
  const options = ['1 L', '20 L', '200 ml'].map((Pack) => ({ skuCode: Pack, values: { Pack } }));
  assert.deepEqual(optionChoices({ name: 'Apex Ultima', optionNames: ['Pack'], options }), [
    { name: 'Pack', values: ['200 ml', '1 L', '20 L'] },
  ]);
});
