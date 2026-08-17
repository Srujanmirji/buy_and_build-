import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { EstateRepository } from './estate.repository.js';
import { EstateService } from './estate.service.js';

const PENDING = {
  city: 'Hubballi',
  createdAt: new Date('2026-08-17T12:00:00Z'),
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'PROP-2026-000001',
  localityPublic: 'Gokul Road',
  monthlyRentPaise: null,
  pincode: '580030',
  postedByUserId: 'poster-1',
  propertyType: 'apartment' as const,
  purpose: 'sale' as const,
  referralCode: 'BNBASHA1',
  reviewerFeedback: null,
  salePricePaise: 7500000000n,
  state: 'Karnataka',
  status: 'published' as const,
  reviewedAt: null,
  title: '3 BHK near Gokul Road',
};

function buildService(overrides: Record<string, unknown> = {}) {
  const calls: { awardedFor?: string; awardedCode?: string | null; status?: string } = {};
  const repository = {
    async findAwaitingReview() {
      return PENDING;
    },
    async setModerationResult(_id: string, status: 'published' | 'rejected') {
      calls.status = status;
      return { ...PENDING, status };
    },
    async awardForApprovedListing(listingId: string, referralCode: string | null) {
      calls.awardedFor = listingId;
      calls.awardedCode = referralCode;
      return { agentCode: 'BNBASHA1', paid: true as const, points: 400 };
    },
    ...overrides,
  } as unknown as EstateRepository;

  return { calls, service: new EstateService(repository) };
}

test('a submitted listing is live immediately, before any review', async () => {
  // The point of the change: sellers do not wait on a queue to be visible.
  const calls: { status?: string } = {};
  const repository = {
    async create(input: Record<string, unknown>) {
      calls.status = 'published';
      return { ...PENDING, ...input, status: 'published' as const };
    },
  } as unknown as EstateRepository;

  const listing = await new EstateService(repository).submit(
    {
      title: 'A listing',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Gokul Road',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 100,
    },
    'user-1',
  );

  assert.equal(listing.status, 'published');
});

test('keeping a reviewed listing pays the referring agent', async () => {
  const { calls, service } = buildService();

  const result = await service.moderate(PENDING.id, { decision: 'approve' }, 'admin-1');

  assert.equal(result.listing.status, 'published');
  assert.deepEqual(result.award, { paid: true, points: 400, agentCode: 'BNBASHA1' });
  assert.equal(calls.awardedCode, 'BNBASHA1');
});

test('taking a listing down pays nobody', async () => {
  // The award must never fire on posting, or an agent could farm it by having
  // junk listings submitted under their code.
  const { calls, service } = buildService();

  const result = await service.moderate(
    PENDING.id,
    { decision: 'reject', reviewerFeedback: 'Photos do not match the address' },
    'admin-1',
  );

  assert.equal(result.listing.status, 'rejected');
  assert.equal(result.award.paid, false);
  assert.equal(calls.awardedFor, undefined);
});

test('taking a listing down requires a customer-safe explanation', async () => {
  const { calls, service } = buildService();

  await assert.rejects(
    () => service.moderate(PENDING.id, { decision: 'reject' }, 'admin-1'),
    /needs a customer-safe explanation/,
  );
  assert.equal(calls.status, undefined);
});

test('a listing already reviewed cannot be reviewed again', async () => {
  // This is what stops a double-clicked Approve paying twice.
  const { service } = buildService({
    async findAwaitingReview() {
      return null;
    },
  });

  await assert.rejects(
    () => service.moderate(PENDING.id, { decision: 'approve' }, 'admin-1'),
    /No listing awaiting review/,
  );
});

test('a refused award still leaves the listing up', async () => {
  // A self-referral or an unknown code is not a reason to remove a valid
  // listing from the marketplace — it is a reason to pay nobody.
  const { service } = buildService({
    async awardForApprovedListing() {
      return { paid: false as const, reason: 'self_referral' as const };
    },
  });

  const result = await service.moderate(PENDING.id, { decision: 'approve' }, 'admin-1');

  assert.equal(result.listing.status, 'published');
  assert.equal(result.award.paid, false);
  assert.equal(result.award.reason, 'self_referral');
});

test('a sale needs a price and a rental needs a rent', async () => {
  const { service } = buildService();
  const base = {
    city: 'Hubballi',
    localityPublic: 'Gokul Road',
    propertyType: 'apartment' as const,
    relationship: 'owner' as const,
    state: 'Karnataka',
    title: 'A listing',
  };

  await assert.rejects(
    () => service.submit({ ...base, purpose: 'sale' }, 'user-1'),
    /needs a sale price/,
  );
  await assert.rejects(
    () => service.submit({ ...base, purpose: 'rent' }, 'user-1'),
    /needs a monthly rent/,
  );
});
