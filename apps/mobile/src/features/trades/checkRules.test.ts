import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
  ProviderVerificationCheck,
  ProviderVerificationChecks,
} from '@buybuild/contracts/types';
import {
  badgeRule,
  checkHeaders,
  leadKind,
  orderedKinds,
  readReference,
  referenceShown,
} from './checkRules.ts';

const check = (
  kind: ProviderVerificationCheck['kind'],
  status: ProviderVerificationCheck['status'],
  reference = 'TL/1',
): ProviderVerificationCheck => ({
  kind,
  status,
  reference,
  fileName: 'file.jpg',
  reviewerNote: null,
  uploadedAt: '2026-12-25T00:00:00.000Z',
  reviewedAt: null,
});

const summary = (...checks: ProviderVerificationCheck[]): ProviderVerificationChecks => ({
  kinds: ['identity', 'gstin', 'trade_licence'],
  checks,
  isVerified: false,
});

test('a PAN is read in full only, with its shape, and a pasted dash made plain', () => {
  assert.deepEqual(readReference('identity', ' abcde1234f '), { ok: true, value: 'abcde1234f' });
  assert.deepEqual(readReference('identity', '••••••234F'), {
    ok: false,
    error: 'Type your 10-character PAN in full, like ABCDE1234F.',
  });
  assert.deepEqual(readReference('trade_licence', 'TL–2026/1'), { ok: true, value: 'TL-2026/1' });
  assert.deepEqual(readReference('gstin', '29ABC\n'), { ok: true, value: '29ABC' });
});

test('a number with letters a header cannot carry is refused with the reason', () => {
  const read = readReference('trade_licence', 'ಪರವಾನಗಿ 1');
  assert.equal(read.ok, false);
  assert.match(read.ok ? '' : read.error, /English letters and numbers/);
});

test('the number goes in a header and the file name goes encoded', () => {
  assert.deepEqual(checkHeaders('ABCDE1234F', 'ಪ್ಯಾನ್ card.jpg'), {
    'X-Reference': 'ABCDE1234F',
    'X-File-Name': encodeURIComponent('ಪ್ಯಾನ್ card.jpg'),
  });
});

test('a PAN shows as its last four and nothing else, other numbers as sent', () => {
  assert.equal(referenceShown(check('identity', 'pending', '••••••234F')), 'PAN ending 234F');
  // Even a server that sent it whole would not get it on the screen.
  assert.equal(referenceShown(check('identity', 'pending', 'ABCDE1234F')), 'PAN ending 234F');
  assert.equal(referenceShown(check('gstin', 'approved', '29ABCDE1234F1Z5')), '29ABCDE1234F1Z5');
});

test('what was sent back comes first, then what is still missing', () => {
  assert.deepEqual(
    orderedKinds(summary(check('identity', 'approved'), check('trade_licence', 'rejected'))),
    ['trade_licence', 'gstin', 'identity'],
  );
});

test('the form that opens by itself is the first thing still needed', () => {
  assert.equal(leadKind(summary()), 'identity');
  assert.equal(leadKind(summary(check('identity', 'pending'))), 'gstin');
  // A GSTIN or a trade licence: one of them is enough.
  assert.equal(
    leadKind(summary(check('identity', 'pending'), check('trade_licence', 'pending'))),
    null,
  );
  assert.equal(
    leadKind(summary(check('identity', 'approved'), check('gstin', 'rejected'))),
    'gstin',
  );
});

test('the badge rule names what this business is asked for', () => {
  assert.equal(
    badgeRule(['identity', 'gstin', 'trade_licence']),
    'your PAN card and your GSTIN or trade licence',
  );
  assert.equal(
    badgeRule(['identity', 'gstin', 'trade_licence', 'coa']),
    'your PAN card, your GSTIN or trade licence and your Council of Architecture registration',
  );
});
