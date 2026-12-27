import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NO_CHOICES,
  atPincode,
  bagName,
  choiceParams,
  choiceQuery,
  choicesFrom,
  filterCount,
  isBackwards,
  productCount,
  sendableBrands,
  toggled,
  toggledType,
  withTicked,
} from './materialFilters.ts';
import { searchReturnPath } from '../marketplace/enquiry.ts';
import { shelfQuery } from './paging.ts';

const SELLER = '0b7f9c3e-1a2b-4c3d-9e8f-0123456789ab';
const full = {
  types: ['opc', 'ppc'],
  brands: ['acc'],
  sellers: [SELLER],
  inStock: true,
  minPrice: '100',
  maxPrice: '450',
  sort: 'price_asc' as const,
};

test('the choices go into the address and come back the same', () => {
  assert.deepEqual(choicesFrom(choiceParams(full)), full);
  assert.deepEqual(choicesFrom({}), NO_CHOICES);
});

test('clearing empties every parameter, so setParams really removes them', () => {
  assert.deepEqual(choiceParams(NO_CHOICES), {
    subcategory: '',
    brand: '',
    seller: '',
    inStock: '',
    minPrice: '',
    maxPrice: '',
    sort: '',
  });
});

test('what a link could carry and the server would refuse is dropped, not sent', () => {
  const read = choicesFrom({
    subcategory: 'opc,NOT A SLUG,opc',
    brand: ['acc', 'ambuja'],
    seller: 'not-an-id',
    inStock: 'yes',
    minPrice: '-1',
    maxPrice: '4.5',
    sort: 'cheapest',
  });
  assert.deepEqual(read, { ...NO_CHOICES, types: ['opc'] });
});

test('the server is asked in paise, the address holds rupees', () => {
  assert.deepEqual(choiceQuery(full), [
    'subcategory=opc,ppc',
    'brand=acc',
    `seller=${SELLER}`,
    'inStock=true',
    'minPrice=10000',
    'maxPrice=45000',
    'sort=price_asc',
  ]);
  assert.deepEqual(choiceQuery(NO_CHOICES), []);
});

test('without a pincode nothing about price, seller or stock is sent', () => {
  assert.deepEqual(atPincode(full, null), {
    ...NO_CHOICES,
    types: ['opc', 'ppc'],
    brands: ['acc'],
  });
  assert.equal(atPincode(full, '580020'), full);
  assert.equal(
    shelfQuery({ pincode: null, q: '', category: 'cement', choices: full }, 0),
    'limit=100&offset=0&category=cement&subcategory=opc,ppc&brand=acc',
  );
});

test('a filter button counts what narrows the list, not the order', () => {
  assert.equal(filterCount(NO_CHOICES), 0);
  // Two types, a brand, a seller, stock, and one price range.
  assert.equal(filterCount(full), 6);
  assert.equal(filterCount({ ...NO_CHOICES, sort: 'price_desc' }), 0);
});

test('a lowest price above the highest is caught', () => {
  assert.equal(isBackwards({ minPrice: '500', maxPrice: '400' }), true);
  assert.equal(isBackwards({ minPrice: '400', maxPrice: '400' }), false);
  assert.equal(isBackwards({ minPrice: '500', maxPrice: '' }), false);
});

test('ticking adds and unticks', () => {
  assert.deepEqual(toggled(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggled(['a', 'b'], 'a'), ['b']);
});

test('a sub-category and one of its types are never both ticked', () => {
  const opc = { slug: 'opc', subcategories: [{ slug: 'opc_43' }, { slug: 'opc_53' }] };
  assert.deepEqual(toggledType(['opc_53', 'ppc'], opc, 'opc'), ['ppc', 'opc']);
  assert.deepEqual(toggledType(['opc', 'ppc'], opc, 'opc_53'), ['ppc', 'opc_53']);
  assert.deepEqual(toggledType(['opc'], opc, 'opc'), []);
  assert.deepEqual(toggledType(['opc_43'], opc, 'opc_53'), ['opc_43', 'opc_53']);
});

test('signing in from a filtered search comes back to the same filters', () => {
  assert.equal(
    searchReturnPath(['(materials)', '(find)', 'material-search'], {
      q: 'opc',
      category: 'cement',
      filters: choiceParams({ ...NO_CHOICES, brands: ['acc', 'ambuja'], sort: 'price_asc' }),
    }),
    '/(materials)/(find)/material-search?q=opc&category=cement&brand=acc%2Cambuja&sort=price_asc',
  );
});

test('a cement type shows the short name in brackets, and a count reads as words', () => {
  assert.equal(bagName('Ordinary Portland Cement (OPC)'), 'OPC');
  assert.equal(bagName('White Cement'), 'White');
  assert.equal(productCount(1), '1 product');
  assert.equal(productCount(0), '0 products');
  assert.equal(productCount(11450), '11,450 products');
});

test('a ticked option the answer left out stays, at no products, so it can be unticked', () => {
  const options = [{ id: 'acc', name: 'ACC', count: 2 }];
  assert.deepEqual(withTicked(options, ['acc', 'ambuja'], () => 'Ambuja'), [
    ...options,
    { id: 'ambuja', name: 'Ambuja', count: 0 },
  ]);
  assert.deepEqual(withTicked(options, [], () => ''), options);
});

test('a brand the server would refuse a request over is not offered', () => {
  const brands = [{ slug: 'acc' }, { slug: 'a'.repeat(60) }, { slug: 'a'.repeat(61) }];
  assert.deepEqual(sendableBrands(brands), brands.slice(0, 2));
});
