import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SellerEnquiry } from '@buybuild/contracts/types';
import {
  asEnquiryStatus,
  emptyFilterWords,
  emptyInboxWords,
  enquiryActions,
  enquiryPages,
  enquiryWhen,
  isAlertsOffered,
  nextEnquiryPage,
  isNotSeller,
  quantityWords,
  sendStatus,
  sendSummary,
  waitingWords,
} from './enquiries.ts';

const NOW = new Date(2026, 11, 25, 15, 0);
const at = (day: number, hour = 10, minute = 20) =>
  new Date(2026, 11, day, hour, minute).toISOString();

test('the address holds only a state the server knows', () => {
  assert.equal(asEnquiryStatus('called'), 'called');
  assert.equal(asEnquiryStatus('answered'), null);
  assert.equal(asEnquiryStatus(undefined), null);
});

test('today says the time, yesterday says so, older says the date', () => {
  assert.equal(enquiryWhen(at(25), NOW), 'Today, 10:20 am');
  assert.equal(enquiryWhen(at(24), NOW), 'Yesterday');
  assert.equal(enquiryWhen(at(22), NOW), '22 December');
  assert.equal(enquiryWhen('not a date', NOW), '');
});

test('a quantity reads with its unit, and none is said when none was given', () => {
  assert.equal(quantityWords(50, 'bag'), '50\u00a0bags');
  assert.equal(quantityWords(1, 'bag'), '1\u00a0bag');
  assert.equal(quantityWords(500, 'kg'), '500\u00a0kg');
  assert.equal(quantityWords(100000, 'brick'), '1,00,000\u00a0bricks');
  assert.equal(quantityWords(5, null), '5');
  assert.equal(quantityWords(null, 'bag'), null);
});

test('each state offers the next one, and a closed enquiry can be reopened', () => {
  const to = (status: SellerEnquiry['status'], isFeature = false) =>
    enquiryActions(status, isFeature).map((action) => `${action.label}>${action.status}`);
  assert.deepEqual(to('new'), ['Mark called>called', 'Close>closed']);
  assert.deepEqual(to('new', true), ['Mark called>called', 'Close enquiry>closed']);
  assert.deepEqual(to('called'), ['Close>closed']);
  assert.deepEqual(to('closed'), ['Reopen>new']);
});

const enquiry = (id: string) => ({ id }) as SellerEnquiry;
const page = (number: number, total: number, ids: string[]) => ({
  items: ids.map(enquiry),
  total,
  page: number,
  limit: 2,
  newCount: number,
});

test('a repeat on the next page is listed once, and the count is the latest', () => {
  const merged = enquiryPages([page(1, 4, ['a', 'b']), page(2, 4, ['b', 'c'])]);
  assert.deepEqual(
    merged.items.map((each) => each.id),
    ['a', 'b', 'c'],
  );
  assert.equal(merged.newCount, 2);
});

test('there is a next page until the total is reached', () => {
  assert.equal(nextEnquiryPage(page(1, 3, ['a', 'b'])), 2);
  assert.equal(nextEnquiryPage(page(2, 3, ['c'])), undefined);
  assert.equal(nextEnquiryPage(page(2, 9, [])), undefined);
});

test('how many are waiting is said only as the server counted it', () => {
  assert.equal(waitingWords(2), '2 waiting for a call with your price.');
  assert.equal(waitingWords(0), 'Nobody is waiting for a call.');
  assert.equal(waitingWords(undefined), 'Call buyers back with your price.');
});

test('an empty New filter does not say the seller marks enquiries new', () => {
  assert.deepEqual(emptyFilterWords('new'), {
    title: 'No new enquiries',
    message: 'New ones appear here when a buyer asks.',
  });
  assert.deepEqual(emptyFilterWords('called'), {
    title: 'Nothing marked called',
    message: 'Enquiries move here as you mark them.',
  });
  assert.equal(emptyFilterWords('closed').title, 'Nothing marked closed');
});

test('an account with no shop is told apart from a failure', () => {
  assert.equal(isNotSeller({ code: 'NOT_A_SELLER' }), true);
  assert.equal(isNotSeller({ code: 'SELLER_SUSPENDED' }), false);
  assert.equal(isNotSeller(new Error('offline')), false);
  assert.equal(isNotSeller(null), false);
});

const row = (over: Partial<SellerEnquiry>): SellerEnquiry => ({
  ...enquiry('a'),
  createdAt: at(25),
  buyerName: 'Asha',
  buyerPhone: '+919000000000',
  pincode: '580020',
  productName: 'OPC 53 Cement',
  quantity: 50,
  unit: 'bag',
  message: null,
  status: 'new',
  ...over,
});

test('one send reads as one enquiry with every product and quantity', () => {
  const send = sendSummary([row({}), row({ id: 'b', productName: 'River sand', quantity: null })]);
  assert.deepEqual(send.products, [
    { id: 'a', name: 'OPC 53 Cement', amount: '50\u00a0bags' },
    { id: 'b', name: 'River sand', amount: null },
  ]);
  assert.equal(send.about, 'OPC 53 Cement and 1 more');
  assert.equal(sendSummary([row({ productName: null })]).about, null);
});

test('a send marked in part shows the step still to be done', () => {
  assert.equal(sendStatus([row({ status: 'closed' }), row({ status: 'new' })]), 'new');
  assert.equal(sendStatus([row({ status: 'closed' }), row({ status: 'called' })]), 'called');
  assert.equal(sendStatus([row({ status: 'closed' })]), 'closed');
});

// The server counts sends, so a page holds more rows than its limit.
test('the next page still follows the count of sends when a page holds more rows', () => {
  assert.equal(nextEnquiryPage(page(1, 3, ['a', 'b', 'c', 'd', 'e'])), 2);
  assert.equal(nextEnquiryPage(page(2, 3, ['f'])), undefined);
});

test('a notification is promised only when alerts are on', () => {
  assert.match(emptyInboxWords(true), /you get a notification\.$/);
  assert.doesNotMatch(emptyInboxWords(false), /notification/);
});

test('the alerts switch is offered to a shop only where it can be turned on and is off', () => {
  const off = { isPushAvailable: true, isReady: true, isEnabled: false, hasShop: true };
  assert.equal(isAlertsOffered(off), true);
  assert.equal(isAlertsOffered({ ...off, isPushAvailable: false }), false);
  assert.equal(isAlertsOffered({ ...off, isReady: false }), false);
  assert.equal(isAlertsOffered({ ...off, isEnabled: true }), false);
  assert.equal(isAlertsOffered({ ...off, hasShop: false }), false);
});
