import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import { groupByProduct, mergeOptions } from '../catalogue/grouping.ts';
import {
  cardPrice,
  enquireLabel,
  heroCard,
  manyOf,
  oneOf,
  packOf,
  priceSpan,
  priceWords,
  productShareMessage,
  sellersNote,
  shopCount,
  shopRows,
  shopShareMessage,
  specWords,
  unbroken,
} from './productWords.ts';

const sku = (over: Partial<Sku>): Sku =>
  ({
    id: 'a',
    offerId: 'o',
    sellerId: 's',
    skuCode: 'a',
    name: 'ACC Gold',
    category: 'cement',
    specification: '50 kg bag',
    unit: 'bag',
    pricePaise: 40_000,
    inStock: true,
    priceRange: { lowPaise: 43_000, highPaise: 48_000 },
    ...over,
  }) as Sku;
const cards = (...rows: Sku[]) => mergeOptions(groupByProduct(rows));
const only = (row: Sku) => {
  const [card] = cards(row);
  assert.ok(card);
  return card;
};

test('units read as words where they are words', () => {
  assert.equal(manyOf('bag'), 'bags');
  assert.equal(manyOf('ton'), 'tons');
  assert.equal(manyOf('box'), 'boxes');
  assert.equal(manyOf('kg'), 'kg');
  assert.equal(oneOf('bag'), 'a bag');
});

test('a pack is named only when the specification is one', () => {
  assert.equal(packOf('bag', '50 kg bag'), '50 kg bag');
  assert.equal(packOf('bag', '53 grade'), null);
  assert.equal(packOf('kg', undefined), null);
});

test('a price says what it is for, and a missing one is not invented', () => {
  assert.deepEqual(cardPrice(only(sku({}))), {
    price: '₹430 to ₹480',
    caption: 'per 50\u00a0kg bag, incl. GST',
  });
  assert.deepEqual(priceWords(null, 'bag'), { price: 'Price on request' });
});

test('one size’s pack does not speak for every size', () => {
  const card = { ...only(sku({})), moreOptions: 2 };
  assert.equal(cardPrice(card).caption, 'per bag, incl. GST');
});

test('sellers are counted only when they are sellers', () => {
  assert.equal(sellersNote(only(sku({})).group), '1 shop near you');
  assert.equal(sellersNote(only(sku({ inStock: false })).group), 'Out of stock near you');
  assert.equal(sellersNote(only(sku({ sellerId: null })).group), undefined);
  assert.equal(
    sellersNote(only(sku({ offerId: null, pricePaise: null })).group),
    'No shop near you yet',
  );
});

test('the home opens on a photographed, priced product, other than cement when there is one', () => {
  const list = cards(
    sku({}),
    sku({ id: 'b', skuCode: 'b', category: 'steel', priceRange: null }),
    sku({ id: 'c', skuCode: 'c', category: 'steel', sellerId: null }),
    sku({ id: 'd', skuCode: 'd', category: 'steel' }),
  );
  assert.equal(heroCard(list, () => true)?.group.id, 'd');
  assert.equal(heroCard(list, (card) => card.group.id !== 'd')?.group.id, 'a');
  assert.equal(
    heroCard(list, () => false),
    null,
  );
  // Nothing priced, as without a pincode: a photo alone is enough.
  assert.equal(heroCard(list, (card) => card.group.id === 'b')?.group.id, 'b');
});

test('a shop opens on one wide product, then two to a row, losing nothing', () => {
  assert.deepEqual(shopRows([1, 2, 3, 4]), [[1], [2, 3], [4]]);
  assert.deepEqual(shopRows([1]), [[1]]);
  assert.deepEqual(shopRows([]), []);
});

test('a range reads low to high, and equal ends are one figure', () => {
  assert.equal(priceSpan({ lowPaise: 42_500, highPaise: 47_000 }), '₹425 to ₹470');
  assert.equal(priceSpan({ lowPaise: 42_500, highPaise: 42_500 }), '₹425');
});

test('a product is shared by its website address, or by name when there is none', () => {
  assert.equal(
    productShareMessage('ACC Gold', 'mat-101', 'https://x.in/'),
    'ACC Gold\nhttps://x.in/materials/mat-101',
  );
  assert.equal(productShareMessage('ACC Gold', 'mat-101', ''), 'ACC Gold on Buy N Build');
  assert.equal(
    shopShareMessage('Shree Traders', 's-1', 'https://x.in/'),
    'Shree Traders\nhttps://x.in/materials/sellers/s-1',
  );
  assert.equal(shopShareMessage('Shree Traders', 's-1', ''), 'Shree Traders on Buy N Build');
});

test('a shop with nothing for the pincode says so, not a zero', () => {
  assert.equal(shopCount(0, '580023'), 'No products for 580023 yet');
  assert.equal(shopCount(1, '580023'), '1 product for 580023');
  assert.equal(shopCount(7754, '580020'), '7,754 products for 580020');
});

test('a number never parts from its unit, and matching still sees the plain space', () => {
  assert.equal(unbroken('50 kg bag'), '50\u00a0kg bag');
  assert.equal(unbroken('12 mm'), '12\u00a0mm');
  assert.equal(unbroken('OPC cement'), 'OPC cement');
  assert.equal(packOf('bag', '50 kg bag'), '50 kg bag');
});

test('Enquire names the shop when there is only one', () => {
  assert.equal(enquireLabel(1, 'Shree Traders'), 'Enquire with Shree Traders');
  assert.equal(enquireLabel(1), 'Enquire with 1 shop');
  assert.equal(enquireLabel(3, 'Shree Traders'), 'Enquire with all shops');
});

test('a specification does not say its own label twice', () => {
  assert.equal(specWords('Grade: 43 Grade'), '43\u00a0Grade');
  assert.equal(specWords('Grade: 43 Grade | Weight: 50 kg'), '43\u00a0Grade | Weight: 50\u00a0kg');
  // Steel and the rest read as they are stored.
  for (const words of ['Size: 8 mm', 'Grade: Fe 550D', 'Diameter: 12 mm, Grade: Fe 500D', 'Grade: OPC 53', '50 kg bag']) {
    assert.equal(specWords(words), unbroken(words));
  }
});
