import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as site from '../../../../web/src/shared/lib/contact-details.ts';
import { CONTACT_FACTS, SUPPORT_EMAIL } from './companyFacts.ts';

/** The app keeps its own copy, so this fails when the website's changes. */
test('the contact details are the website’s own', () => {
  assert.equal(SUPPORT_EMAIL, site.SUPPORT_EMAIL);
  const said = Object.fromEntries(CONTACT_FACTS.map(({ label, value }) => [label, value]));
  // The address is written without the website's spaced hyphen before the pincode.
  assert.equal(said['Registered address'], site.REGISTERED_ADDRESS.replace(' - ', ' '));
  assert.equal(said.Company?.toUpperCase(), site.COMPANY_NAME);
  assert.equal(said.CIN, site.COMPANY_CIN);
  assert.equal(said.GSTIN, site.COMPANY_GSTIN);
});

test('the app shows no phone line of its own', () => {
  // The website has shown one since 28 December 2026; the app gives the email.
  assert.ok(!CONTACT_FACTS.some(({ label }) => /phone/i.test(label)));
});
