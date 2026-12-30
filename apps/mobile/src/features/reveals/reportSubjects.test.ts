import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTACT_CONFIRM, REPORT_COPY, reportPath, reportWhy } from './reportSubjects.ts';

test('a listing keeps its wording and adds two reasons', () => {
  assert.deepEqual(REPORT_COPY.listing, {
    reasons: [
      { id: 'listed_by_broker', label: 'A broker posted it as an owner' },
      { id: 'sold_or_rented', label: 'It is sold or rented already' },
      { id: 'wrong_info', label: 'The details are wrong' },
      { id: 'not_genuine', label: 'It looks fake or like a fraud' },
      { id: 'abusive', label: 'It is rude or spam' },
    ],
    question: 'What is wrong with this listing?',
    received: 'Thanks. Our team will check this listing.',
    alreadyReported: 'You have already reported this listing. Our team will check it.',
    hint: 'Only our team reads this. The poster never sees who reported it.',
    blockTitle: 'Block the person who posted it',
    blockText: 'They can’t reveal your number or send you enquiries, and their properties and businesses leave your app. They are not told.',
    confirmText: CONTACT_CONFIRM,
    whom: 'the person who posted it',
  });
});

test('a business offers the three reasons the API accepts', () => {
  assert.deepEqual(REPORT_COPY.provider.reasons, [
    { id: 'wrong_info', label: 'The details are wrong' },
    { id: 'not_genuine', label: 'It does not look real' },
    { id: 'abusive', label: 'It is rude or spam' },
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
  assert.equal(
    reportPath({ kind: 'requirement', code: 'r1' }),
    '/v1/listings/requirements/r1/reports',
  );
  assert.equal(
    reportPath({ kind: 'response', code: 's1' }),
    '/v1/listings/requirement-responses/s1/reports',
  );
  assert.equal(reportPath({ kind: 'material', code: 'CEM-1' }), '/v1/catalogue/skus/CEM-1/reports');
  assert.equal(reportPath({ kind: 'lead', code: 'l1' }), '/v1/contact-reveals/received/l1/reports');
});

test('a post, a response, a lead and a product offer the same three reasons as a business', () => {
  for (const kind of ['requirement', 'response', 'lead', 'material'] as const) {
    assert.deepEqual(REPORT_COPY[kind].reasons, REPORT_COPY.provider.reasons);
    assert.match(REPORT_COPY[kind].received, /^Thanks\. Our team will check this /);
  }
});

test('blocking from the board or a response never says their leads or Leads change', () => {
  for (const kind of ['requirement', 'response'] as const) {
    const { blockText, confirmText } = REPORT_COPY[kind];
    for (const text of [blockText, confirmText]) {
      assert.match(text, /your Leads don’t change/);
      assert.doesNotMatch(text, /leave your Leads|leave your app/);
    }
  }
  assert.match(
    REPORT_COPY.requirement.blockText,
    /^Posts like this one from them leave your board\./,
  );
  assert.match(REPORT_COPY.response.blockText, /^Their responses are hidden\./);
});

test('a project is reported to its own page and blocks its builder', () => {
  assert.equal(reportPath({ kind: 'project', code: 'PRJ-1' }), '/v1/projects/public/PRJ-1/reports');
  assert.deepEqual(REPORT_COPY.project.reasons, REPORT_COPY.provider.reasons);
  assert.equal(REPORT_COPY.project.whom, 'this builder');
  assert.notEqual(REPORT_COPY.project.confirmText, CONTACT_CONFIRM);
});

test('a builder is reported to its own page and blocked by its slug', () => {
  assert.equal(
    reportPath({ kind: 'builder', code: 'sample-developers' }),
    '/v1/projects/builders/sample-developers/reports',
  );
  assert.equal(REPORT_COPY.builder.whom, 'this builder');
});

test('a shop is reported to the seller endpoint, in the three reasons, without calling it a listing', () => {
  assert.equal(reportPath({ kind: 'seller', code: 'a/b' }), '/v1/catalogue/sellers/a%2Fb/reports');
  assert.deepEqual(REPORT_COPY.seller.reasons, REPORT_COPY.provider.reasons);
  assert.equal(REPORT_COPY.seller.question, 'What is wrong with this shop?');
  assert.equal(REPORT_COPY.seller.hint, 'Only our team reads this. The shop never sees who reported it.');
});

test('Send report says what it is waiting for until a reason is chosen', () => {
  assert.equal(reportWhy(null), 'Choose a reason to send the report.');
  assert.equal(reportWhy('wrong_info'), '');
});
