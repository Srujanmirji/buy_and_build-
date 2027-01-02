import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import type { ShelfCard } from './grouping.ts';
import { pricedFirst, relatedCards, searchTitle, shelfLayout, shelfNote, shelfPrice, singleWords, yardCards } from './shelfLayout.ts';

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
  const product = { skuCode: id, category, unit, specification, imageUrl: photo ? `/${id}.jpg` : null };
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

test('related products leave out the product and its other sizes, priced ones first', () => {
  const row = (id: string, group: string | null = null, isPriced = true) =>
    ({
      id,
      skuCode: id,
      name: id,
      pricePaise: null,
      offerId: null,
      priceRange: isPriced ? { lowPaise: 1, highPaise: 2 } : null,
      group: group && { id: group, name: group, optionCount: 2, priceRange: null },
    }) as unknown as Sku;
  const names = (rows: Sku[], own: Sku, count = 4) => relatedCards(rows, own, count).map((each) => each.name);
  const own = row('bar-8', 'bar');
  const rows = [own, row('bar-12', 'bar'), row('bare', null, false), row('wire'), row('mesh-1', 'mesh'), row('mesh-2', 'mesh')];
  assert.deepEqual(names(rows, own), ['wire', 'mesh', 'bare']);
  assert.deepEqual(names(rows, own, 2), ['wire', 'mesh']);
  assert.deepEqual(names([row('wire'), row('bare')], row('wire')), ['bare']);
  assert.deepEqual(names([own], own), []);
});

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

test('the home opens on two cements and one other material, steel before the rest', () => {
  const names = (cement: ShelfCard[], cards: ShelfCard[]) => yardCards(cement, cards).map((c) => c.name);
  const cement = ['a', 'b', 'c'].map((id) => card(id, { category: 'cement' }));
  const tile = card('t', { category: 'tiles' });
  assert.deepEqual(names(cement, [...cement, tile, card('s')]), ['a', 'b', 's']);
  assert.deepEqual(names(cement, [tile]), ['a', 'b', 't']);
  // The same cement is on both shelves, and is shown once.
  assert.deepEqual(names([card('a', { category: 'cement', price: false })], cement), ['a', 'b', 'c']);
  assert.deepEqual(names([], [tile]), ['t']);
  assert.deepEqual(names([], []), []);
});

test('a price is shown only for a pincode, and "on request" only where someone has it', () => {
  assert.deepEqual(shelfPrice(card('a'), null), {});
  assert.deepEqual(shelfPrice(card('a', { price: false }), null), {});
  assert.deepEqual(shelfPrice(card('a', { price: false, unpriced: ['s1'] }), null), {});
  assert.deepEqual(shelfPrice(card('a', { price: false, unpriced: [null] }), '580020'), {});
  assert.deepEqual(shelfPrice(card('a', { price: false, unpriced: [null, 's1'] }), '580020'), { price: 'Price on request' });
  assert.equal(shelfPrice(card('a'), '580020').caption, 'per 50\u00a0kg bag, incl. GST');
});

test('options are counted on the lead only, and no seller is claimed without a pincode', () => {
  assert.equal(shelfNote(card('a', { more: 11, sellers: 2 }), '580020', true), '12 options, 2 shops near you');
  assert.equal(shelfNote(card('a', { more: 11, sellers: 2 }), '580020', false), '2 shops near you');
  assert.equal(shelfNote(card('a', { sellers: 2 }), null, false), undefined);
  assert.equal(shelfNote(card('a', { price: false, sellers: 0, unpriced: ['s1'] }), '580020', false), undefined);
  assert.equal(shelfNote(card('a', { price: false, sellers: 0 }), '580020', false), 'No shop near you yet');
});

test('the pair under the shops is the first two, priced ones first', () => {
  const names = pricedFirst([card('a', { price: false }), card('b'), card('c'), card('d')], 2).map((c) => c.name);
  assert.deepEqual(names, ['b', 'c']);
});

test('a search that found nothing offers its words one at a time, never a number', () => {
  assert.deepEqual(singleWords('Marble dust 40 kg marble'), ['marble', 'dust']);
  assert.deepEqual(singleWords('टाइल्स cement'), ['टाइल्स', 'cement']);
  assert.deepEqual(singleWords(''), []);
});
