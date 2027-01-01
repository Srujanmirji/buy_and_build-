import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MyMaterialEnquiry, MyMaterialEnquiryPage } from '@buybuild/contracts/types';
import {
  askedLine,
  enquiryName,
  isBaggedCement,
  nextSentPage,
  sendSummary,
  sentEnquiries,
  sentToWords,
  wholeSends,
} from './myEnquiries.ts';

const enquiry = (over: Partial<MyMaterialEnquiry> = {}): MyMaterialEnquiry => ({
  id: 'a',
  createdAt: '2026-12-12T05:00:00.000Z',
  skuCode: 'SKU-1',
  productName: 'TMT steel bars',
  imageUrl: null,
  unit: 'kg',
  quantity: 500,
  pincode: '580021',
  message: null,
  sellers: [{ sellerId: 's1', businessName: 'Sample Traders' }],
  ...over,
});

const page = (number: number, total: number, ids: string[]): MyMaterialEnquiryPage => ({
  items: ids.map((id) => enquiry({ id })),
  total,
  page: number,
  limit: 2,
});

test('a new send between two pages does not show one twice', () => {
  const rows = sentEnquiries([page(1, 3, ['a', 'b']), page(2, 4, ['b', 'c'])]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ['a', 'b', 'c'],
  );
});

test('the next page is asked for only while there is more', () => {
  assert.equal(nextSentPage(page(1, 3, ['a', 'b'])), 2);
  assert.equal(nextSentPage(page(2, 3, ['c'])), undefined);
  assert.equal(nextSentPage(page(1, 0, [])), undefined);
});

test('an enquiry to a shop with no product is a general one', () => {
  assert.equal(enquiryName(enquiry()), 'TMT steel bars');
  assert.equal(enquiryName(enquiry({ skuCode: null, productName: null })), 'General enquiry');
});

test('the line says how much and where, with no quantity made up', () => {
  assert.equal(askedLine(enquiry()), '500\u00a0kg for 580021');
  assert.equal(askedLine(enquiry({ quantity: null })), 'For 580021');
});

test('how many shops it went to', () => {
  assert.equal(sentToWords(1), 'Sent to 1 shop');
  assert.equal(sentToWords(2), 'Sent to 2 shops');
});

test('cement is drawn as a plain bag, never as a maker’s photo', () => {
  assert.equal(isBaggedCement(enquiry({ productName: 'OPC 53 Cement', unit: 'bag' })), true);
  assert.equal(
    isBaggedCement(enquiry({ productName: 'Fibre cement sheet', unit: 'piece' })),
    false,
  );
  assert.equal(isBaggedCement(enquiry({ productName: 'Wall putty', unit: 'bag' })), false);
  assert.equal(isBaggedCement(enquiry({ productName: null, unit: null })), false);
});

test('a maker’s cement is caught by its short name and by a longer unit too', () => {
  assert.equal(isBaggedCement(enquiry({ productName: 'OPC 53 Grade', unit: 'bag' })), true);
  assert.equal(isBaggedCement(enquiry({ productName: 'PPC 50kg', unit: '50 kg bag' })), true);
});

const A = { sellerId: 's1', businessName: 'Sample Traders' };
const B = { sellerId: 's2', businessName: 'Demo Hardware' };

test('one send lists its shops once, and names them under a product only when they differ', () => {
  const same = sendSummary([enquiry({ id: 'a', sellers: [A, B] }), enquiry({ id: 'b', sellers: [B, A] })]);
  assert.deepEqual(same.shops, [A, B]);
  assert.deepEqual(
    same.products.map((product) => product.onlyShops),
    [null, null],
  );

  const differ = sendSummary([
    enquiry({ id: 'a', sellers: [A] }),
    enquiry({ id: 'b', sellers: [A, B], productName: 'River sand', quantity: null }),
  ]);
  assert.deepEqual(differ.shops, [A, B]);
  assert.deepEqual(differ.products, [
    { id: 'a', skuCode: 'SKU-1', name: 'TMT steel bars', amount: '500\u00a0kg', onlyShops: 'Sample Traders' },
    { id: 'b', skuCode: 'SKU-1', name: 'River sand', amount: null, onlyShops: null },
  ]);
});

test('the last send of a page waits for the next page, which may hold more of it', () => {
  assert.deepEqual(wholeSends(['new', 'cut'], true), ['new']);
  assert.deepEqual(wholeSends(['new', 'cut'], false), ['new', 'cut']);
  // One send filling a whole page is as long as a send gets, so nothing is missing.
  assert.deepEqual(wholeSends(['only'], true), ['only']);
});
