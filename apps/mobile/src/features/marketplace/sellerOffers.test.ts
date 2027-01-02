import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areSizes,
  dispatchText,
  optionChoices,
  isExactly,
  optionFor,
  pickedSeller,
  productSellersState,
  sellerCards,
  sellerDetail,
  sortSellers,
  stockText,
  withGstPaise,
  type StockingSeller,
  millimetres,
  sizeColumns,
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
  assert.equal(stockText(seller('A', 1, { stockQty: 1000 }), 'bag'), '1,000\u00a0bags in stock');
  assert.equal(stockText(seller('A', 1, { stockQty: 1 }), 'bag'), '1\u00a0bag in stock');
  assert.equal(stockText(seller('A', 1, { stockQty: 500 }), 'kg'), '500\u00a0kg in stock');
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
  assert.equal(isExactly(group, onB12, 'Diameter', '8 mm'), false);
  assert.equal(isExactly(group, onB12, 'Diameter', '12 mm'), true);
  assert.equal(isExactly(group, onB12, 'Grade', 'Fe 550D'), true);
});

test('packs run from millilitres to litres, however the server sent them', () => {
  const options = ['1 L', '20 L', '200 ml'].map((Pack) => ({ skuCode: Pack, values: { Pack } }));
  assert.deepEqual(optionChoices({ name: 'Apex Ultima', optionNames: ['Pack'], options }), [
    { name: 'Pack', values: ['200 ml', '1 L', '20 L'] },
  ]);
});

const PRICING = { unit: 'bag', gstRateBp: 2800, sort: 'price_asc' as const };

test('a card to compare: price with GST, stock and dispatch, the cheapest who has it marked', () => {
  const cards = sellerCards(
    [
      seller('Dear', 40500, { dispatchDays: 1 }),
      seller('Cheap', 36500, { stockQty: 40, dispatchDays: 0 }),
      seller('Cheaper but out', 30000, { inStock: false }),
    ],
    PRICING,
  );
  assert.deepEqual(cards[0], {
    id: 'Cheap',
    name: 'Cheap',
    inStock: true,
    price: '₹467.20',
    stock: '40\u00a0bags in stock',
    dispatch: 'Dispatch same day',
    isCheapest: true,
  });
  assert.deepEqual(cards.map((card) => [card.id, card.isCheapest]), [['Cheap', true], ['Dear', false], ['Cheaper but out', false]]);
});

test('the cheapest stays marked under another sort, and one seller alone is not marked', () => {
  const sellers = [seller('Dear', 40500), seller('Cheap', 36500)];
  const dear = sellerCards(sellers, { ...PRICING, sort: 'price_desc' });
  assert.deepEqual(dear.map((card) => [card.id, card.isCheapest]), [['Dear', false], ['Cheap', true]]);
  assert.equal(sellerCards([seller('Only', 100)], PRICING)[0]?.isCheapest, false);
  assert.equal(sellerCards([seller('Unsaid', undefined), seller('Out', 1, { inStock: false })], PRICING).some((card) => card.isCheapest), false);
  assert.equal(sellerCards([seller('Unsaid', undefined)], PRICING)[0]?.price, null);
});

test('who sells it: no pincode, loading, could not load, nobody, or the cards', () => {
  const failed = new Error('Could not load the sellers for this product.');
  const data = { items: [seller('A', 100)] };
  assert.equal(productSellersState(null, { data: undefined, error: null }, PRICING).kind, 'no-pincode');
  assert.equal(productSellersState('580020', { data: undefined, error: null }, PRICING).kind, 'loading');
  assert.deepEqual(productSellersState('580020', { data: undefined, error: failed }, PRICING), { kind: 'error', error: failed });
  assert.equal(productSellersState('580020', { data: { items: [] }, error: null }, PRICING).kind, 'none');
  // A refresh that failed keeps the sellers already on screen.
  assert.equal(productSellersState('580020', { data, error: failed }, PRICING).kind, 'ready');
});

test('sizes in millimetres are drawn as dots, anything else is not', () => {
  assert.equal(millimetres('12 mm'), 12);
  assert.equal(millimetres('Fe 500D'), null);
  assert.equal(areSizes(['8 mm', '10 mm', '12 mm']), true);
  assert.equal(areSizes(['20 kg', '10 mm']), false);
  assert.equal(areSizes(['10 mm']), false);
});

test('size tiles keep one width, and split evenly when a phone cannot take them in one row', () => {
  // The card's inside is 292, 307 and 340 on phones 360, 375 and 412 wide.
  const columns = (row: number, count: number) => sizeColumns(row, count).columns;

  assert.deepEqual([292, 307, 340].map((row) => columns(row, 6)), [3, 3, 3]);
  assert.deepEqual([292, 307, 340].map((row) => columns(row, 7)), [3, 3, 3]);
  for (const row of [292, 307, 340]) {
    for (const count of [6, 7]) {
      const { columns: across, width } = sizeColumns(row, count);
      assert.ok(width >= 84 && across * width + (across - 1) * 10 <= row);
    }
  }
});

test('the enquiry sheet shows a shop’s price with the product’s own GST', () => {
  const shop = seller('s', 38000, { dispatchDays: 0 });
  assert.equal(sellerDetail(shop, 2800), '₹486.40 incl. GST, dispatch same day');
  assert.equal(sellerDetail(shop, 500), '₹399 incl. GST, dispatch same day');
  assert.equal(sellerDetail(seller('s', undefined), 2800), undefined);
  assert.equal(sellerDetail(seller('s', 38000, { inStock: false }), 2800), 'Out of stock now');
});
