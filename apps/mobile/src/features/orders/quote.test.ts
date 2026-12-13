import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basketSummary, checkoutSummary, deliveryLine, quoteFailure, quoteStateOf, type QuoteState } from './quote.ts';

const ESTIMATE = { subtotalPaise: 190_000, gstPaise: 53_200, totalPaise: 243_200 };
const QUOTE = { sellerName: 'Hubballi Traders', subtotalPaise: 190_000, gstPaise: 53_200, deliveryPaise: 15_000, totalPaise: 258_200 };

test('a quoted basket shows the server’s subtotal, GST, delivery and total', () => {
  const summary = checkoutSummary({ kind: 'quoted', quote: QUOTE }, ESTIMATE);

  assert.deepEqual(summary.rows, [
    { label: 'Subtotal', value: '₹1,900' },
    { label: 'GST', value: '₹532' },
    { label: 'Delivery', value: '₹150' },
    { label: 'Total', value: '₹2,582', isStrong: true },
  ]);
  assert.equal(summary.note, null);
  assert.equal(summary.canPlace, true);
  assert.equal(JSON.stringify(summary).includes('Quoted when you place the order'), false);
  assert.equal(JSON.stringify(summary).includes('Estimated'), false);
});

test('a server ₹0 delivery reads ₹0, never Free', () => {
  const summary = checkoutSummary({ kind: 'quoted', quote: { ...QUOTE, deliveryPaise: 0, totalPaise: 243_200 } }, ESTIMATE);

  assert.equal(summary.rows[2]?.value, '₹0');
  assert.equal(/free/i.test(JSON.stringify(summary)), false);
});

test('before a quote, the delivery row says why it has no figure, and ordering still works', () => {
  const cases: [QuoteState, string][] = [
    [{ kind: 'idle' }, 'Enter your pincode'],
    [{ kind: 'loading' }, 'Working out delivery…'],
    [{ kind: 'signed_out' }, 'Sign in to see delivery'],
    [{ kind: 'failed' }, 'Shown before you pay'],
  ];
  for (const [state, delivery] of cases) {
    const summary = checkoutSummary(state, ESTIMATE);
    assert.equal(summary.rows[2]?.value, delivery);
    assert.deepEqual(summary.rows[3], { label: 'Total before delivery', value: '₹2,432', isStrong: true });
    assert.equal(summary.canPlace, true);
  }
  assert.equal(checkoutSummary({ kind: 'failed' }, ESTIMATE).note, 'Couldn’t work out delivery. It will be shown before you pay.');
});

test('a basket from several sellers says so, and cannot be placed', () => {
  const state = quoteFailure({ status: 409, code: 'MIXED_SELLERS', message: 'One seller per order.' });
  const summary = checkoutSummary(state, ESTIMATE);

  assert.equal(summary.note, 'These items come from different sellers. Remove items so one seller remains.');
  assert.equal(summary.canPlace, false);
});

test('a pincode nobody serves says to try another, and cannot be placed', () => {
  const state = quoteFailure({ status: 409, code: 'PINCODE_NOT_SERVICEABLE', message: 'We don’t deliver to 999999 yet.' });
  const summary = checkoutSummary(state, ESTIMATE);

  assert.equal(summary.note, 'We don’t deliver to 999999 yet. Try a different pincode.');
  assert.equal(summary.canPlace, false);
});

test('any other refusal shows the server’s words and blocks ordering', () => {
  const summary = checkoutSummary(quoteFailure({ status: 409, code: 'NOT_ENOUGH_STOCK', message: 'Only 3 left.' }), ESTIMATE);

  assert.equal(summary.note, 'Only 3 left. Remove these items or change the pincode.');
  assert.equal(summary.canPlace, false);
});

test('signed out is a prompt, not an error; anything else is a failure', () => {
  assert.deepEqual(quoteFailure({ status: 401, message: 'Sign in' }), { kind: 'signed_out' });
  assert.deepEqual(quoteFailure({ status: 503, message: 'Down' }), { kind: 'failed' });
  assert.deepEqual(quoteFailure(new TypeError('Network request failed')), { kind: 'failed' });
});

const READY = { isPincodeValid: true, isSignedIn: true, itemCount: 1, isCatalogueLoading: false, data: undefined, error: null };

test('the state follows the pincode, the sign-in, then the answer', () => {
  assert.deepEqual(quoteStateOf({ ...READY, isPincodeValid: false, data: QUOTE }), { kind: 'idle' });
  assert.deepEqual(quoteStateOf({ ...READY, isSignedIn: false }), { kind: 'signed_out' });
  assert.deepEqual(quoteStateOf(READY), { kind: 'loading' });
  assert.deepEqual(quoteStateOf({ ...READY, data: QUOTE }), { kind: 'quoted', quote: QUOTE });
});

test('a refusal from a refetch wins over the answer kept from before', () => {
  const error = { status: 409, code: 'NOT_ENOUGH_STOCK', message: 'Only 3 left.' };
  assert.equal(quoteStateOf({ ...READY, data: QUOTE, error }).kind, 'refused');
});

test('nothing to quote only reads as working while the catalogue loads', () => {
  assert.deepEqual(quoteStateOf({ ...READY, itemCount: 0, isCatalogueLoading: true }), { kind: 'loading' });
  assert.deepEqual(quoteStateOf({ ...READY, itemCount: 0 }), { kind: 'failed' });
});

const ASIAN = { sellerName: 'Asian Depot', subtotalPaise: 100_000, gstPaise: 18_000, totalPaise: 118_000 };
const HUBBALLI = { sellerName: 'Hubballi Traders', subtotalPaise: 50_000, gstPaise: 9_000, totalPaise: 59_000 };
const quoted = (estimate: typeof ASIAN, deliveryPaise: number): QuoteState => ({
  kind: 'quoted',
  quote: { sellerName: estimate.sellerName, subtotalPaise: estimate.subtotalPaise, gstPaise: estimate.gstPaise, deliveryPaise, totalPaise: estimate.totalPaise + deliveryPaise },
});

test('one seller keeps today’s summary exactly', () => {
  const state = quoted(ASIAN, 15_000);
  assert.deepEqual(basketSummary([{ estimate: ASIAN, state }]), checkoutSummary(state, ASIAN));
});

test('several sellers: one row per seller, and a total once every seller is quoted', () => {
  const summary = basketSummary([
    { estimate: ASIAN, state: quoted(ASIAN, 15_000) },
    { estimate: HUBBALLI, state: quoted(HUBBALLI, 0) },
  ]);

  assert.deepEqual(summary.rows, [
    { label: 'Asian Depot', value: '₹1,330' },
    { label: 'Hubballi Traders', value: '₹590' },
    { label: 'Total, 2 orders', value: '₹1,920', isStrong: true },
  ]);
  assert.equal(summary.canPlace, true);
  assert.equal(summary.note, null);
});

test('several sellers: until every seller is quoted, every row and the total are before delivery, and add up', () => {
  const summary = basketSummary([
    { estimate: ASIAN, state: quoted(ASIAN, 15_000) },
    { estimate: HUBBALLI, state: { kind: 'failed' } },
  ]);

  assert.deepEqual(summary.rows, [
    { label: 'Asian Depot', value: '₹1,180 before delivery' },
    { label: 'Hubballi Traders', value: '₹590 before delivery' },
    { label: 'Total before delivery, 2 orders', value: '₹1,770', isStrong: true },
  ]);
  assert.equal(summary.canPlace, true);
});

test('several sellers: nothing is placed while a seller’s delivery is still being worked out', () => {
  // Placing then could order from one seller and be refused by the next.
  const summary = basketSummary([
    { estimate: ASIAN, state: quoted(ASIAN, 15_000) },
    { estimate: HUBBALLI, state: { kind: 'loading' } },
  ]);
  assert.equal(summary.canPlace, false);
  assert.equal(summary.note, 'Working out delivery for every seller…');
});

test('one seller refused blocks the whole basket, and says which', () => {
  const summary = basketSummary([
    { estimate: ASIAN, state: quoted(ASIAN, 15_000) },
    { estimate: HUBBALLI, state: { kind: 'refused', code: 'SELLER_DOES_NOT_SERVE', message: 'Hubballi Traders doesn’t deliver to 580020.' } },
  ]);

  assert.equal(summary.canPlace, false);
  assert.equal(summary.note, 'Hubballi Traders can’t deliver this order. Remove their items or change the pincode.');
});

test('a delivery quote that failed for one seller does not block, and says so', () => {
  const summary = basketSummary([
    { estimate: ASIAN, state: quoted(ASIAN, 15_000) },
    { estimate: HUBBALLI, state: { kind: 'failed' } },
  ]);
  assert.equal(summary.canPlace, true);
  assert.equal(summary.note, 'Couldn’t work out delivery for every seller. It will be shown before you pay.');
});

test('each seller’s own delivery line: a figure, ₹0 as ₹0, the wait, or the refusal', () => {
  assert.equal(deliveryLine(quoted(ASIAN, 15_000)), 'Delivery ₹150');
  assert.equal(deliveryLine(quoted(ASIAN, 0)), 'Delivery ₹0');
  assert.equal(deliveryLine({ kind: 'loading' }), 'Working out delivery…');
  assert.equal(deliveryLine({ kind: 'idle' }), 'Delivery: enter your pincode');
  assert.equal(
    deliveryLine({ kind: 'refused', code: 'SELLER_DOES_NOT_SERVE', message: 'Hubballi Traders doesn’t deliver to 580020.' }),
    'Hubballi Traders doesn’t deliver to 580020. Remove these items or change the pincode.',
  );
});
