import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { shopCategory, shopNotice, shopState } from './shopState.ts';

const page = (total: number): SellerStorePage => ({
  seller: { id: 's1', businessName: 'Sample Supplies', productCount: total, categories: [] },
  items: [],
  total,
  page: 1,
  limit: 24,
});
const refused = (code?: string) => Object.assign(new Error('refused'), { status: 404, code });
const kind = (data: SellerStorePage | undefined, error: Error | null) => shopState('580020', { data, error }).kind;

test('not serving the pincode, listing nothing and failing to load are three answers', () => {
  assert.equal(kind(undefined, refused('SELLER_NOT_HERE')), 'not-here');
  assert.equal(kind(page(0), null), 'nothing-listed');
  assert.equal(kind(undefined, new Error('Network request failed')), 'error');
});

test('no such shop has its own answer, and any other 404 is only a failure to load', () => {
  assert.equal(kind(undefined, refused('SELLER_NOT_FOUND')), 'no-such-shop');
  assert.equal(kind(undefined, refused()), 'error');
});

test('a failed refresh keeps the shop, unless the server says it no longer comes here', () => {
  assert.equal(kind(page(3), new Error('Network request failed')), 'ready');
  assert.equal(kind(page(3), refused('SELLER_NOT_HERE')), 'not-here');
});

test('before a pincode and while loading', () => {
  assert.equal(shopState(null, { data: undefined, error: null }).kind, 'no-pincode');
  assert.equal(shopState(null, { data: page(3), error: null }).kind, 'no-pincode');
  assert.equal(kind(undefined, null), 'loading');
});

test('the words say which it is', () => {
  assert.deepEqual(shopNotice('not-here', '580020'), {
    title: 'This shop doesn’t serve 580020',
    message: 'It may be outside their area, or they are not selling right now. Try another pincode.',
  });
  assert.equal(shopNotice('no-such-shop', '580020').title, 'This shop isn’t here');
});

test('the category in the address counts only when the shop has it', () => {
  const listed = [{ slug: 'cement', name: 'Cement', productCount: 4 }];
  assert.equal(shopCategory('cement', listed), 'cement');
  assert.equal(shopCategory('steel', listed), null);
  assert.equal(shopCategory('', listed), null);
  assert.equal(shopCategory(undefined, listed), null);
});
