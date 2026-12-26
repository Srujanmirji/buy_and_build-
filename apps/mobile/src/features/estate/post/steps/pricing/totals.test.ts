import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { moveInSum, perSqft, pgMonth, rentByYear, tenantReturn } from './totals.ts';

const FLAT: OwnerListingDraft = { ...EMPTY_DRAFT, purpose: 'rent', category: 'residential', propertyType: 'apartment', price: '28,000', deposit: '56000', maintenance: '2000', maintenanceIncluded: 'no' };

test('a tenant pays the first rent, the deposit and a month of upkeep', () => {
  assert.equal(moveInSum(FLAT)?.total.value, '₹86,000');
  assert.equal(moveInSum({ ...FLAT, maintenanceIncluded: 'yes' })?.total.value, '₹84,000');
});

test('no sum while an amount is missing, unreadable, or not a month’s', () => {
  assert.equal(moveInSum({ ...FLAT, deposit: '' }), null);
  assert.equal(moveInSum({ ...FLAT, maintenance: '1.2.3' }), null);
  assert.equal(moveInSum({ ...FLAT, maintenancePeriod: 'yearly' }), null);
  assert.equal(moveInSum({ ...FLAT, rentMode: 'lease' }), null);
});

test('the rent rises on the year before it', () => {
  const office = { ...FLAT, price: '72000', leaseDuration: '3', rentEscalation: '5' };
  assert.deepEqual(rentByYear(office).map((line) => line.value), ['₹72,000', '₹75,600', '₹79,380']);
  assert.equal(rentByYear({ ...office, leaseDuration: '2' }).length, 2);
  assert.deepEqual(rentByYear({ ...office, rentEscalation: '' }), []);
});

test('the return is a year of the tenant’s rent over the price', () => {
  const shop = { ...FLAT, price: '6800000', currentLeaseRent: '38000', isPreLeased: 'yes' } as const;
  assert.deepEqual(tenantReturn(shop)?.total, { label: 'Return on ₹68 L', value: '6.7% a year' });
  assert.equal(tenantReturn({ ...shop, isPreLeased: 'no' }), null);
});

test('a PG bed’s month adds what is charged on top', () => {
  const room = { ...EMPTY_DRAFT.pgRooms[0], id: 'a', sharing: '2', rent: '7500' } as OwnerListingDraft['pgRooms'][number];
  const pg: OwnerListingDraft = { ...EMPTY_DRAFT, category: 'pg', propertyType: 'pg', purpose: 'rent', pgRooms: [room], meals: ['breakfast'], foodCharges: 'fixed_monthly', foodCharge: '2500', electricityCharge: '500', moveInCharge: '1000' };
  assert.equal(pgMonth(pg)?.total.value, '₹10,500');
  assert.equal(pgMonth(pg)?.note, 'New guests also pay ₹1,000 to join.');
  assert.equal(pgMonth({ ...pg, foodCharges: 'per_meal' }), null);
});

test('a rate needs both the amount and the area', () => {
  assert.equal(perSqft({ ...FLAT, area: '1800', areaUnit: 'sqft' }, '72000'), '₹40 a sq ft');
  assert.equal(perSqft(FLAT, '72000'), '');
});
