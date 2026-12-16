import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OwnedListing } from '@buybuild/contracts/types';
import { fromOwnedListing, startRequest, toDraftPatch } from './post-draft.ts';
import { EMPTY_DRAFT, restoreDraft, stepErrors, type OwnerListingDraft } from './post-property.ts';

const AGENT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'agent',
  agentMandate: 'authorized_agent',
  purpose: 'rent',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15000',
};

test('an agent draft starts with the referral code, trimmed and upper-cased', () => {
  const request = startRequest({ ...AGENT, referralCode: ' raj8412 ' });
  assert.equal(request.referralCode, 'RAJ8412');
  assert.equal(request.relationship, 'authorized_agent');
});

test('a builder draft starts as a developer representative, and no code means none sent', () => {
  const request = startRequest({ ...AGENT, role: 'builder', agentMandate: '' });
  assert.equal(request.relationship, 'developer_rep');
  assert.equal(request.referralCode, undefined);
});

test('an owner never sends a referral code, even one typed before switching role', () => {
  assert.equal(startRequest({ ...AGENT, role: 'owner', referralCode: 'RAJ8412' }).referralCode, undefined);
});

test('the referral code is fixed when the draft starts: a save never sends it', () => {
  assert.equal('referralCode' in toDraftPatch({ ...AGENT, referralCode: 'RAJ8412' }), false);
});

test('the basics step refuses a code the API would, and only for agents and builders', () => {
  assert.match(stepErrors('basics', { ...AGENT, referralCode: 'BNB-RAJ-8412' }).referralCode ?? '', /4 to 16/);
  assert.match(stepErrors('basics', { ...AGENT, referralCode: 'ABC' }).referralCode ?? '', /4 to 16/);
  assert.equal(stepErrors('basics', { ...AGENT, referralCode: 'raj8412' }).referralCode, undefined);
  assert.equal(stepErrors('basics', { ...AGENT, referralCode: '' }).referralCode, undefined);
  assert.equal(stepErrors('basics', { ...AGENT, role: 'owner', referralCode: 'x' }).referralCode, undefined);
});

test('an agent save sends the brokerage as basis points, and an owner never does', () => {
  assert.equal(toDraftPatch({ ...AGENT, brokerage: '1.5' }).brokerageBp, 150);
  assert.equal(toDraftPatch({ ...AGENT, role: 'owner', agentMandate: '', brokerage: '1.5' }).brokerageBp, undefined);
});

test('a saved browser draft keeps its referral code; a resumed server draft holds it on the server, not in the form', () => {
  const owned = {
    listing: { id: 'd-1', purpose: 'rent', propertyType: 'apartment', city: 'Dharwad', state: 'Karnataka', referralCode: 'RAJ8412' },
    status: 'draft',
    relationship: 'developer_rep',
  } as unknown as OwnedListing;
  const draft = fromOwnedListing(owned);
  // OwnedListing does not carry it back; the server keeps the one the draft started with.
  assert.equal(draft.referralCode, '');
  assert.equal(draft.role, 'builder');
  assert.equal(restoreDraft(JSON.parse(JSON.stringify({ ...AGENT, referralCode: 'RAJ8412' }))).referralCode, 'RAJ8412');
});
