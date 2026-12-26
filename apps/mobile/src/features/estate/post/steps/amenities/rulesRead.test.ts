import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { clockTime, ruleLines } from './rulesRead.ts';

const texts = (draft: OwnerListingDraft) => ruleLines(draft).map((line) => line.text);

test('a time is read in 12 hours, and half a time not at all', () => {
  assert.deepEqual(['22:30', '0:05', '12:00', '22:', '25:00', ''].map(clockTime), ['10:30 pm', '12:05 am', '12:00 pm', '', '', '']);
});

test('a home’s rules say who, what and how long', () => {
  const flat: OwnerListingDraft = { ...EMPTY_DRAFT, purpose: 'rent', category: 'residential', propertyType: 'apartment', tenants: ['company', 'family'], pets: 'no', lockInMonths: '6', noticeMonths: '1' };
  assert.deepEqual(texts(flat), ['Family or company lease', 'No pets', 'Stay at least 6 months', 'Give 1 month of notice']);
  assert.deepEqual(texts({ ...flat, tenants: [], pets: '', lockInMonths: '0', noticeMonths: '' }), []);
});

test('a PG’s rules start with its gate', () => {
  const pg: OwnerListingDraft = { ...EMPTY_DRAFT, purpose: 'rent', category: 'pg', propertyType: 'pg', gateClosesAt: '22:30', guests: 'no', pgLockInDays: '90', pgNoticeDays: '30' };
  assert.deepEqual(texts(pg), ['Gate closes at 10:30 pm', 'No overnight visitors', 'Stay at least 90 days', 'Give 30 days of notice']);
});
