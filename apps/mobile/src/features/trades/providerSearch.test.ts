import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  areaNote,
  canRetryLookup,
  pincodeWhy,
  providerSearchPath,
  searchArea,
  signInReturn,
  siteNote,
} from './providerSearch.ts';

test('the search names the trade and the district only when there is one', () => {
  assert.equal(providerSearchPath({ trade: null, city: null }), '/v1/providers/search?limit=24&offset=0&sort=recent');
  assert.equal(
    providerSearchPath({ trade: 'plumbing', city: 'North & Middle Andaman' }, 24),
    '/v1/providers/search?limit=24&offset=24&sort=recent&category=plumbing&city=North+%26+Middle+Andaman',
  );
});

test('typed words are trimmed, cut to what the API takes, and left out when blank', () => {
  const asked = (q: string) => new URLSearchParams(providerSearchPath({ trade: null, city: null, q }).split('?')[1]).get('q');
  assert.equal(asked('  tile work '), 'tile work');
  assert.equal(asked('   '), null);
  assert.equal(asked('x'.repeat(200))?.length, 120);
});

test('the list waits for the district rather than flashing all of India first', () => {
  const base = { pincode: '110001', isAll: false, district: undefined, hasFailed: false };
  assert.deepEqual(searchArea(base), { city: null, isReady: false });
  assert.deepEqual(searchArea({ ...base, district: 'New Delhi' }), { city: 'New Delhi', isReady: true });
});

test('without a pincode, by choice, or when it cannot be looked up, every area is listed', () => {
  const everywhere = { city: null, isReady: true };
  assert.deepEqual(searchArea({ pincode: null, isAll: false, district: undefined, hasFailed: false }), everywhere);
  assert.deepEqual(searchArea({ pincode: '110001', isAll: true, district: 'New Delhi', hasFailed: false }), everywhere);
  assert.deepEqual(searchArea({ pincode: '110001', isAll: false, district: undefined, hasFailed: true }), everywhere);
});

test('a failed pincode lookup can be tried again, unless the pincode is unknown', () => {
  assert.equal(canRetryLookup(null), false);
  assert.equal(canRetryLookup(new TypeError('offline')), true);
  assert.equal(canRetryLookup(Object.assign(new Error('Down'), { status: 503 })), true);
  assert.equal(canRetryLookup(Object.assign(new Error('Unknown pincode'), { status: 404 })), false);
});

test('the note never says businesses are listed when none could be loaded', () => {
  const failed = { pincode: '580020', isAll: false, district: null, hasFailed: true };
  assert.match(areaNote({ ...failed, isListed: true }), /businesses from all areas are listed/);
  assert.equal(areaNote({ ...failed, isListed: false }), 'We could not look up that pincode.');
});

test('the note says which businesses are listed', () => {
  const base = { pincode: '580020', isAll: false, district: 'Dharwad', hasFailed: false, isListed: true };
  assert.equal(areaNote({ ...base, pincode: null, district: null }), 'Enter your pincode to see businesses in your district.');
  assert.equal(areaNote({ ...base, district: null }), 'Finding your district…');
  assert.equal(areaNote(base), 'Businesses in Dharwad.');
  assert.equal(areaNote({ ...base, isAll: true }), 'Businesses from all areas.');
});

test('signing in comes back to the same search, not an unfiltered one', () => {
  assert.equal(
    signInReturn('/services/search', { trade: 'plumbers', q: 'pipe works', all: '580020' }),
    '/services/search?trade=plumbers&q=pipe+works&all=580020',
  );
  assert.equal(signInReturn('/services/search', { trade: '', q: '' }), '/services/search');
  // The trade is already in this path, and a page's own `code` is not a filter.
  assert.equal(
    signInReturn('/trades/electricians', { trade: 'electricians', all: '580020' }),
    '/trades/electricians?all=580020',
  );
  assert.equal(
    signInReturn('/services/SRV-2026-000001', { code: 'SRV-2026-000001' }),
    '/services/SRV-2026-000001',
  );
  // Property search has its own filters, and the heart comes back to them too.
  assert.equal(
    signInReturn('/properties', { purpose: 'rent', city: 'Pune', bhk: '2,3', q: '', search: undefined }),
    '/properties?purpose=rent&city=Pune&bhk=2%2C3',
  );
});

test('a group’s address asks for all of its categories', () => {
  const path = providerSearchPath({ trade: 'pest-control', city: null });
  const category = new URL(path, 'http://x').searchParams.get('category');
  assert.equal(category, 'pest_control_b2b,pest_control,commercial_pest_control,residential_pest_control');
});

test('Show says what it is waiting for until the pincode is whole', () => {
  assert.equal(pincodeWhy('580020'), '');
  assert.equal(pincodeWhy('58'), 'Enter a 6-digit pincode to use Show.');
  assert.equal(pincodeWhy('', 'Show shops'), 'Enter a 6-digit pincode to use Show shops.');
});

test('the line under the site pincode follows what is typed', () => {
  const next = 'Tap Show shops to see who serves this pincode.';
  const account = { pincode: '580020', isFromAccount: true };
  const none = { pincode: null, isFromAccount: false };
  assert.equal(siteNote({ ...none, typed: '58002' }), 'Enter a 6-digit pincode to use Show shops.');
  assert.equal(siteNote({ ...none, typed: '580020' }), next);
  assert.equal(
    siteNote({ ...none, typed: '', city: 'Hubballi' }),
    'Hubballi has many pincodes. Enter a 6-digit pincode to use Show shops.',
  );
  assert.equal(siteNote({ ...none, typed: '580020', city: 'Hubballi' }), next);
  assert.match(siteNote({ ...account, typed: '580020' }), /^From your account\./);
  assert.equal(siteNote({ ...account, typed: '560001' }), next);
});
