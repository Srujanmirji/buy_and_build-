import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heldFormFor, holdEnquiry, takeEnquiry, type HeldEnquiry } from './enquiryHold.ts';

const held: HeldEnquiry = {
  place: '/material/mat-101',
  target: { product: { skuCode: 'mat-101', name: 'UltraTech Super', unit: 'bag', gstRateBp: 2800 }, preselect: 's1' },
  chosen: ['s1', 's2'],
  quantityText: '40',
  message: 'By Friday',
  signOutCount: 0,
};

test('what a guest typed comes back once, to the page that asked', () => {
  holdEnquiry(held);
  assert.equal(takeEnquiry('/materials', 0), null);
  assert.deepEqual(takeEnquiry('/material/mat-101', 0), held);
  assert.equal(takeEnquiry('/material/mat-101', 0), null);
});

test('a newer enquiry replaces the one held', () => {
  holdEnquiry(held);
  holdEnquiry({ ...held, place: '/shop/s1', target: { seller: { id: 's1', businessName: 'Sample Traders' } } });
  assert.equal(takeEnquiry('/material/mat-101', 0), null);
  assert.equal(takeEnquiry('/shop/s1', 0)?.message, 'By Friday');
});

test('somebody signing out takes what was typed with them', () => {
  holdEnquiry(held);
  assert.equal(takeEnquiry('/material/mat-101', 1), null);
  assert.equal(takeEnquiry('/material/mat-101', 0), null);
});

test('a tap on the same thing gets what was typed back; on anything else it starts empty', () => {
  const { target } = held;
  assert.equal(heldFormFor(held, { product: target.product })?.message, 'By Friday');
  assert.deepEqual(heldFormFor(held, { product: target.product })?.chosen, ['s1', 's2']);
  // A seller chosen by this tap outranks the ticks held from before.
  assert.equal(heldFormFor(held, { product: target.product, preselect: 's3' })?.chosen, null);

  assert.equal(heldFormFor(held, { product: { skuCode: 'mat-202', name: 'Sand', unit: 'cft', gstRateBp: 500 } }), undefined);
  assert.equal(heldFormFor(held, { product: target.product, seller: { id: 's1', businessName: 'Sample Traders' } }), undefined);
  assert.equal(heldFormFor(null, target), undefined);
});

test('what was filled in on your list comes back once, and not after a sign-out', () => {
  const list: HeldEnquiry = { ...held, place: '/material-list', target: {}, quantityText: '' };
  holdEnquiry(list);
  const back = takeEnquiry('/material-list', 0);
  assert.deepEqual(heldFormFor(back, {}), { chosen: ['s1', 's2'], quantityText: '', message: 'By Friday' });
  assert.equal(takeEnquiry('/material-list', 0), null);
  holdEnquiry(list);
  assert.equal(takeEnquiry('/material-list', 1), null);
});
