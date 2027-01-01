import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redirectFor, safeNext } from '../../lib/routeGuard.ts';
import {
  buildEnquiry,
  canEnquire,
  enquiryOutcome,
  enquiryStep,
  initialPick,
  keepPicked,
  parseQuantity,
  rangeLabel,
  searchReturnPath,
  signInPath,
  togglePick,
} from './enquiry.ts';

const A = '6f1c2a54-1d1e-4a37-9b55-0c8f7d3e2a10';
const B = '7a2d3b65-2e2f-4b48-8c66-1d9f8e4f3b21';

test('a range says it includes GST, and one figure when the ends meet', () => {
  assert.equal(
    rangeLabel({ lowPaise: 43000, highPaise: 48000 }, 'bag'),
    '₹430 to ₹480 / bag incl. GST',
  );
  assert.equal(rangeLabel({ lowPaise: 43000, highPaise: 43000 }, 'bag'), '₹430 / bag incl. GST');
});

test('in-stock sellers start ticked, at most five', () => {
  const sellers = [
    { id: 'out', inStock: false },
    ...['1', '2', '3', '4', '5', '6'].map((id) => ({ id, inStock: true })),
  ];
  assert.deepEqual(initialPick(sellers), ['1', '2', '3', '4', '5']);
});

test('a seller chosen on the product page starts as the only one ticked', () => {
  const sellers = [
    { id: A, inStock: true },
    { id: B, inStock: true },
  ];
  assert.deepEqual(initialPick(sellers, B), [B]);
  // One no longer selling it here: the usual pick.
  assert.deepEqual(initialPick(sellers, 'gone'), [A, B]);
});

test('a sixth seller cannot be ticked, and a ticked one can be unticked', () => {
  const five = ['1', '2', '3', '4', '5'];
  assert.deepEqual(togglePick(five, '6'), five);
  assert.deepEqual(togglePick(five, '3'), ['1', '2', '4', '5']);
  assert.deepEqual(togglePick(['1'], '2'), ['1', '2']);
});

test('the quantity is optional, and a whole number within the API limits', () => {
  assert.deepEqual(parseQuantity('  '), { ok: true, quantity: undefined });
  assert.deepEqual(parseQuantity('120'), { ok: true, quantity: 120 });
  assert.equal(parseQuantity('2.5').ok, false);
  assert.equal(parseQuantity('0').ok, false);
  assert.equal(parseQuantity('1000001').ok, false);
});

test('an enquiry needs a pincode and a seller, and leaves out what was not given', () => {
  const draft = {
    pincode: '580020',
    sellerIds: [A, B],
    skuCode: 'mat-101',
    quantityText: '',
    message: '  ',
  };
  assert.deepEqual(buildEnquiry(draft), {
    ok: true,
    request: { pincode: '580020', sellerIds: [A, B], skuCode: 'mat-101' },
  });
  assert.deepEqual(buildEnquiry({ ...draft, quantityText: '40', message: ' By Friday ' }), {
    ok: true,
    request: {
      pincode: '580020',
      sellerIds: [A, B],
      skuCode: 'mat-101',
      quantity: 40,
      message: 'By Friday',
    },
  });
  assert.equal(buildEnquiry({ ...draft, pincode: null }).ok, false);
  assert.equal(buildEnquiry({ ...draft, sellerIds: [] }).ok, false);
  assert.equal(buildEnquiry({ ...draft, message: 'x'.repeat(501) }).ok, false);
});

test('the outcome names who will call, and who already had it', () => {
  assert.deepEqual(
    enquiryOutcome({
      sentTo: [
        { sellerId: A, businessName: 'Sri Basaveshwar Traders' },
        { sellerId: B, businessName: 'Hubli Building Mart' },
      ],
      alreadySent: [],
    }),
    {
      title: '2 shops will call you',
      message: 'Sent to Sri Basaveshwar Traders and Hubli Building Mart. They will use the number on your account.',
    },
  );
  assert.deepEqual(
    enquiryOutcome({
      sentTo: [],
      alreadySent: [{ sellerId: A, businessName: 'Sri Basaveshwar Traders' }],
    }),
    {
      title: 'Already sent',
      message: 'You’d already asked Sri Basaveshwar Traders about this, so it wasn’t sent again.',
    },
  );
});

test('nothing offers an enquiry that would reach nobody', () => {
  assert.equal(canEnquire('590001', 0), false);
  assert.equal(canEnquire('580020', 1), true);
  // Without a pincode the sellers are not known yet, and the sheet asks for it.
  assert.equal(canEnquire(null, 0), true);
});

test('a guest is only ever sent to sign in, however complete the form is', () => {
  const draft = { pincode: '580020', sellerIds: [A], quantityText: '40', message: 'By Friday' };
  assert.deepEqual(enquiryStep(false, draft), { kind: 'sign-in' });
  assert.deepEqual(enquiryStep(false, { ...draft, sellerIds: [] }), { kind: 'sign-in' });
  assert.equal(enquiryStep(true, draft).kind, 'send');
  assert.deepEqual(enquiryStep(true, { ...draft, sellerIds: [] }), { kind: 'fix', error: 'Pick at least one shop.' });
});

test('ticks kept through sign-in drop any seller no longer listed', () => {
  assert.deepEqual(keepPicked([A, 'gone'], [{ id: A }, { id: B }]), [A]);
  assert.deepEqual(keepPicked([], [{ id: A }]), []);
});

test('sign-in comes back to material search in whichever tab asked, words and category kept', () => {
  for (const tab of ['(shop)', '(categories)', '(find)']) {
    const returnTo = searchReturnPath(['(materials)', tab, 'material-search'], { q: 'opc 53 & sand', category: 'cement' });
    assert.equal(returnTo, `/(materials)/${tab}/material-search?q=opc%2053%20%26%20sand&category=cement`);
    const next = new URL(signInPath(returnTo), 'app://x').searchParams.get('next') ?? undefined;
    assert.equal(next, returnTo);
    assert.equal(safeNext(next), returnTo);
    assert.equal(redirectFor({ isRestoring: false, isSignedIn: true, isOnboarded: true, route: 'auth', next }), returnTo);
  }
});

test('a search with no words or category comes back to the bare tab', () => {
  assert.equal(searchReturnPath(['(materials)', '(find)', 'material-search'], { q: '', category: null }), '/(materials)/(find)/material-search');
});

test('sign-in comes back to your list', () => {
  const next = new URL(signInPath('/material-list'), 'app://x').searchParams.get('next') ?? undefined;
  assert.equal(redirectFor({ isRestoring: false, isSignedIn: true, isOnboarded: true, route: 'auth', next }), '/material-list');
});
