import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REPORT_COPY, reportPath } from './reportSubjects.ts';

test('a listing keeps the reasons and wording it has always had', () => {
  assert.deepEqual(REPORT_COPY.listing, {
    reasons: [
      { id: 'listed_by_broker', label: 'Listed by a broker' },
      { id: 'sold_or_rented', label: 'Already sold or rented' },
      { id: 'wrong_info', label: 'Wrong details' },
    ],
    question: 'What is wrong with this listing?',
    received: 'Thanks — our team will check this listing.',
    alreadyReported: 'You have already reported this listing. Our team will check it.',
    hint: 'Only our team reads this. The poster never sees who reported it.',
    blockTitle: 'Block the person who posted it',
    whom: 'the person who posted it',
  });
});

test('a business offers the three reasons the API accepts, worded as on the website', () => {
  assert.deepEqual(REPORT_COPY.provider.reasons, [
    { id: 'wrong_info', label: 'Wrong details' },
    { id: 'not_genuine', label: 'Not genuine' },
    { id: 'abusive', label: 'Abusive or spam' },
  ]);
});

test('nothing on a business sheet calls it a listing', () => {
  const { reasons: _reasons, ...words } = REPORT_COPY.provider;
  assert.doesNotMatch(Object.values(words).join(' '), /listing|poster|posted/i);
});

test('each kind is reported to its own endpoint', () => {
  assert.equal(
    reportPath({ kind: 'listing', code: 'PROP-2026-1' }),
    '/v1/listings/PROP-2026-1/reports',
  );
  assert.equal(
    reportPath({ kind: 'provider', code: 'SRV-2026-1' }),
    '/v1/providers/SRV-2026-1/reports',
  );
  assert.equal(reportPath({ kind: 'provider', code: 'a/b' }), '/v1/providers/a%2Fb/reports');
});
