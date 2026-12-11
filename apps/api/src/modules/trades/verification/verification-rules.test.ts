import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checksFor,
  isCheckKind,
  isProviderVerified,
  normalReference,
  type CheckKind,
} from './verification-rules.js';

/** S5: which checks a business needs for the Verified badge, and what a reference looks like. */

const BADGE: {
  name: string;
  category: string;
  expertTypes: string[];
  approved: CheckKind[];
  verified: boolean;
}[] = [
  {
    name: 'nothing approved',
    category: 'plumbers',
    expertTypes: [],
    approved: [],
    verified: false,
  },
  {
    name: 'identity alone',
    category: 'plumbers',
    expertTypes: [],
    approved: ['identity'],
    verified: false,
  },
  {
    name: 'a GSTIN alone',
    category: 'plumbers',
    expertTypes: [],
    approved: ['gstin'],
    verified: false,
  },
  {
    name: 'identity and a GSTIN',
    category: 'plumbers',
    expertTypes: [],
    approved: ['identity', 'gstin'],
    verified: true,
  },
  {
    name: 'identity and a trade licence',
    category: 'plumbers',
    expertTypes: [],
    approved: ['identity', 'trade_licence'],
    verified: true,
  },
  {
    name: 'a GSTIN and a licence, but no identity',
    category: 'plumbers',
    expertTypes: [],
    approved: ['gstin', 'trade_licence'],
    verified: false,
  },
  {
    name: 'an architect without the Council of Architecture number',
    category: 'architects',
    expertTypes: [],
    approved: ['identity', 'gstin'],
    verified: false,
  },
  {
    name: 'an architect with it',
    category: 'architects',
    expertTypes: [],
    approved: ['identity', 'gstin', 'coa'],
    verified: true,
  },
  {
    name: 'an expert whose type is Architect, without it',
    category: 'expert_advisory',
    expertTypes: ['Civil Engineer', 'Architect'],
    approved: ['identity', 'trade_licence'],
    verified: false,
  },
  {
    name: 'an expert whose type is Architect, with it',
    category: 'expert_advisory',
    expertTypes: ['Architect'],
    approved: ['identity', 'trade_licence', 'coa'],
    verified: true,
  },
  {
    name: 'an expert of another type, without it',
    category: 'expert_advisory',
    expertTypes: ['Structural Engineer'],
    approved: ['identity', 'gstin'],
    verified: true,
  },
];

for (const { name, category, expertTypes, approved, verified } of BADGE) {
  test(`the badge: ${name}`, () => {
    assert.equal(isProviderVerified(category, expertTypes, approved), verified);
  });
}

test('an architect is asked for four checks, anyone else for three', () => {
  assert.deepEqual(checksFor('architects', []), ['identity', 'gstin', 'trade_licence', 'coa']);
  assert.deepEqual(checksFor('expert_advisory', ['Architect']), [
    'identity',
    'gstin',
    'trade_licence',
    'coa',
  ]);
  assert.deepEqual(checksFor('plumbers', []), ['identity', 'gstin', 'trade_licence']);
});

test('there is no Aadhaar check', () => {
  assert.equal(isCheckKind('aadhaar'), false);
  assert.equal(isCheckKind('identity'), true);
});

test('a PAN and a GSTIN are checked for shape, and kept in capitals', () => {
  assert.equal(normalReference('identity', ' abcde1234f '), 'ABCDE1234F');
  assert.equal(normalReference('identity', 'ABCDE12345'), null);
  assert.equal(normalReference('gstin', '29abcde1234f1z5'), '29ABCDE1234F1Z5');
  assert.equal(normalReference('gstin', '29ABCDE1234F1Y5'), null, 'the 14th character is always Z');
  assert.equal(normalReference('gstin', '29ABCDE1234F1Z'), null);
});

test('a licence or Council of Architecture number needs only to look like a number', () => {
  assert.equal(normalReference('trade_licence', 'HDMC/TL/2024/1182'), 'HDMC/TL/2024/1182');
  assert.equal(normalReference('coa', 'CA/2010/12345'), 'CA/2010/12345');
  assert.equal(normalReference('trade_licence', 'ab'), null);
  assert.equal(normalReference('coa', '<script>'), null);
});
