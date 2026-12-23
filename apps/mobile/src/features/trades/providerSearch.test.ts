import assert from 'node:assert/strict';
import { test } from 'node:test';
import { providerSearchPath, searchArea } from './providerSearch.ts';

test('the search names the trade and the district only when there is one', () => {
  assert.equal(providerSearchPath({ trade: null, city: null }), '/v1/providers/search?limit=24&offset=0');
  assert.equal(
    providerSearchPath({ trade: 'plumbing', city: 'North & Middle Andaman' }, 24),
    '/v1/providers/search?limit=24&offset=24&category=plumbing&city=North+%26+Middle+Andaman',
  );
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
