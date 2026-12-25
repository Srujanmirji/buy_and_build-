import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ShelfCard } from './grouping.ts';
import { cementNote, cementTop, leadCard, pricedFirst, searchTitle, shelfLayout, shelfNote, shelfPrice } from './shelfLayout.ts';

interface Options {
  category?: string;
  photo?: boolean;
  price?: boolean;
  sellers?: number;
  unit?: string;
  specification?: string;
  more?: number;
  /** Sellers who named no price; null is a row nobody sells. */
  unpriced?: (string | null)[];
}

function card(id: string, o: Options = {}): ShelfCard {
  const { category = 'steel', photo = true, price = true, sellers = 1, unit = 'bag', specification = '50 kg bag', more = 0, unpriced = [] } = o;
  const product = { category, unit, specification, imageUrl: photo ? `/${id}.jpg` : null };
  return {
    group: { id, product, sellerCount: sellers, offerCount: sellers, isUnavailable: false, offers: unpriced.map((sellerId) => ({ sellerId, pricePaise: null })) },
    name: id,
    priceRange: price ? { lowPaise: 100, highPaise: 200 } : null,
    moreOptions: more,
  } as unknown as ShelfCard;
}

const shape = (cards: ShelfCard[]) =>
  shelfLayout(cards).map((row) => `${row.kind}:${row.kind === 'pair' ? row.cards.map((c) => c.name).join('+') : row.card.name}`);
const bare = { photo: false, price: false };

test('the first product leads, then two to a row, and a bare one is a row of its own', () => {
  assert.deepEqual(shape([card('a'), card('b'), card('c'), card('d', bare)]), ['lead:a', 'pair:b+c', 'row:d']);
});

test('a bare product between two others does not leave a hole', () => {
  assert.deepEqual(shape([card('a'), card('b'), card('c', bare), card('d')]), ['lead:a', 'pair:b+d', 'row:c']);
});

test('an odd product stands alone before the bare ones, and a bare first product does not lead', () => {
  assert.deepEqual(shape([card('a', bare), card('b'), card('c')]), ['row:a', 'lead:b', 'pair:c']);
  assert.deepEqual(shape([]), []);
});

test('the title says what was searched and where', () => {
  assert.deepEqual(searchTitle({ q: 'cement', category: null, pincode: '580020' }), { title: 'Cement near 580020' });
  assert.deepEqual(searchTitle({ q: 'white cement', category: 'Tiles', pincode: '580020' }), { title: 'White cement in Tiles' });
  assert.deepEqual(searchTitle({ q: '', category: 'Steel and metal', pincode: '580020' }), {
    title: 'Steel and metal',
    subtitle: 'Near 580020',
  });
  assert.deepEqual(searchTitle({ q: '', category: null, pincode: null }), { title: 'Materials', subtitle: undefined });
});

test('the cement top takes up to three, priced ones first', () => {
  const names = (cards: ShelfCard[]) => cementTop(cards).map((c) => c.name);
  assert.deepEqual(names([card('a', { price: false }), card('b'), card('c'), card('d'), card('e')]), ['b', 'c', 'd']);
  assert.deepEqual(names([card('a', { price: false }), card('b')]), ['b', 'a']);
  assert.deepEqual(names([]), []);
});

test('the cement note names a pack only when every price is for that pack', () => {
  assert.equal(cementNote([card('a'), card('b')], '580020'), 'For a 50 kg bag, including GST');
  assert.equal(cementNote([card('a'), card('b', { specification: '25 kg bag' })], '580020'), 'Per bag, including GST');
  assert.equal(cementNote([card('a', { more: 2 })], '580020'), 'Per bag, including GST');
  assert.equal(cementNote([card('a'), card('b', { unit: 'kg', specification: '' })], '580020'), 'Including GST');
  assert.equal(cementNote([card('a')], null), 'Set your pincode to see prices near you');
  assert.equal(cementNote([card('a', { price: false })], null), 'Set your pincode to see prices near you');
  assert.equal(cementNote([card('a', { price: false })], '580020'), 'No prices near you yet');
});

test('steel leads the home, never cement', () => {
  const cement = card('c', { category: 'cement' });
  const tile = card('t', { category: 'tiles' });
  assert.equal(leadCard([cement, tile, card('s')])?.name, 's');
  assert.equal(leadCard([cement, tile])?.name, 't');
  assert.equal(leadCard([cement, card('n', { category: 'tiles', ...bare })])?.name, 'n');
  assert.equal(leadCard([cement]), null);
});

test('a price is shown only for a pincode, and "on request" only where someone has it', () => {
  assert.deepEqual(shelfPrice(card('a'), null), {});
  assert.deepEqual(shelfPrice(card('a', { price: false }), null), {});
  assert.deepEqual(shelfPrice(card('a', { price: false, unpriced: ['s1'] }), null), {});
  assert.deepEqual(shelfPrice(card('a', { price: false, unpriced: [null] }), '580020'), {});
  assert.deepEqual(shelfPrice(card('a', { price: false, unpriced: [null, 's1'] }), '580020'), { price: 'Price on request' });
  assert.equal(shelfPrice(card('a'), '580020').caption, 'per 50 kg bag, incl. GST');
});

test('options are counted on the lead only, and no seller is claimed without a pincode', () => {
  assert.equal(shelfNote(card('a', { more: 11, sellers: 2 }), '580020', true), '12 options, 2 sellers near you');
  assert.equal(shelfNote(card('a', { more: 11, sellers: 2 }), '580020', false), '2 sellers near you');
  assert.equal(shelfNote(card('a', { sellers: 2 }), null, false), undefined);
  assert.equal(shelfNote(card('a', { price: false, sellers: 0, unpriced: ['s1'] }), '580020', false), undefined);
  assert.equal(shelfNote(card('a', { price: false, sellers: 0 }), '580020', false), 'No seller near you yet');
});

test('the pair under the shops is the first two, priced ones first', () => {
  const names = pricedFirst([card('a', { price: false }), card('b'), card('c'), card('d')], 2).map((c) => c.name);
  assert.deepEqual(names, ['b', 'c']);
});
