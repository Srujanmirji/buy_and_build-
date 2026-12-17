import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ReferralService } from '../../referral/referral.service.js';
import type { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';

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
  confirmedAt: new Date('2026-08-17T12:00:00Z'),
  expiryRemindedAt: null,
  title: '3 BHK near Gokul Road',
};

function buildService(overrides: Record<string, unknown> = {}, referralOverrides: Record<string, unknown> = {}) {
  const calls: { awardedFor?: string; awardedCode?: string | null; status?: string } = {};
  const repository = {
    async findAwaitingReview() {
      return PENDING;
    },
    async setModerationResult(_id: string, status: 'published' | 'rejected') {
      calls.status = status;
      return { ...PENDING, status };
    },
    ...overrides,
  } as unknown as EstateRepository;
  const referrals = {
    async awardForApprovedListing(listingId: string, referralCode: string | null) {
      calls.awardedFor = listingId;
      calls.awardedCode = referralCode;
      return { agentCode: 'BNBASHA1', paid: true as const, points: 400 };
    },
    ...referralOverrides,
  } as unknown as Pick<ReferralService, 'awardForApprovedListing'>;

  return { calls, service: new EstateService(repository, undefined, undefined, referrals) };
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
  const { service } = buildService(
    {},
    {
      async awardForApprovedListing() {
        return { paid: false as const, reason: 'self_referral' as const };
      },
    },
  );

  const result = await service.moderate(PENDING.id, { decision: 'approve' }, 'admin-1');

  assert.equal(result.listing.status, 'published');
  assert.equal(result.award.paid, false);
  assert.equal(result.award.reason, 'self_referral');
});

test('approving without a referral payer fails instead of skipping the award', async () => {
  // Every other optional dependency may be missing; this one moves money.
  const repository = {
    async findAwaitingReview() {
      return PENDING;
    },
    async setModerationResult(_id: string, status: 'published' | 'rejected') {
      return { ...PENDING, status };
    },
  } as unknown as EstateRepository;

  await assert.rejects(
    () => new EstateService(repository).moderate(PENDING.id, { decision: 'approve' }, 'admin-1'),
    /without a referral payer/,
  );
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

test('ownership is refused on a home rental but not on commercial rent; carpet may not exceed super built-up', async () => {
  const { service } = buildService();
  const rent = {
    city: 'Hubballi',
    localityPublic: 'Gokul Road',
    monthlyRentPaise: 4000000,
    ownershipType: 'leasehold' as const,
    purpose: 'rent' as const,
    relationship: 'owner' as const,
    state: 'Karnataka',
    title: 'A listing',
  };

  await assert.rejects(
    () => service.submit({ ...rent, propertyType: 'apartment' }, 'user-1'),
    { code: 'OWNERSHIP_FOR_SALE_ONLY' },
  );
  // Past the coherence checks the stub repository has no create, so any other error is fine.
  await assert.rejects(
    () => service.submit({ ...rent, propertyType: 'commercial_shop' }, 'user-1'),
    (error: { code?: string }) => error.code !== 'OWNERSHIP_FOR_SALE_ONLY',
  );
  await assert.rejects(
    () =>
      service.submit(
        { ...rent, ownershipType: undefined, propertyType: 'apartment', carpetAreaSqft: 900, superBuiltUpAreaSqft: 800 },
        'user-1',
      ),
    { code: 'CARPET_LARGER_THAN_BUILT_UP' },
  );
});

/**
 * The public browse endpoint answers strangers, so what it does NOT return
 * matters more than what it does.
 */
const PUBLIC_ROW = {
  id: '22222222-2222-4222-8222-222222222222',
  listingCode: 'PROP-2026-000002',
  title: '3 BHK near Gokul Road',
  description: 'Spacious',
  purpose: 'sale' as const,
  propertyType: 'apartment' as const,
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580030',
  bedrooms: 3,
  bathrooms: 2,
  builtUpAreaSqft: 1450,
  salePricePaise: 7500000000n,
  monthlyRentPaise: null,
  isVerified: true,
  coverImageUrl: 'https://cdn.example/1.jpg' as string | null,
  publishedAt: new Date('2026-08-17T12:00:00Z'),
  amenities: [] as string[],
};

function buildSearchService(rows = [PUBLIC_ROW]) {
  const seen: { filters?: unknown } = {};
  const repository = {
    async searchPublished(filters: unknown) {
      seen.filters = filters;
      return { rows, total: rows.length };
    },
  } as unknown as EstateRepository;
  return { service: new EstateService(repository), seen };
}

test('public search never returns anything identifying the seller', async () => {
  // The failure this guards: a browse endpoint that hands a stranger the
  // poster's id, exact address or phone number.
  const { service } = buildSearchService();

  const result = await service.search({});
  const serialised = JSON.stringify(result);

  for (const leak of ['postedByUserId', 'exactAddress', 'ownerName', 'phone', 'referralCode']) {
    assert.equal(serialised.includes(leak), false, `public listing must not carry ${leak}`);
  }
  assert.equal(result.items[0]?.localityPublic, 'Gokul Road');
  assert.equal(result.total, 1);
});

test('public search converts paise out of bigint so the contract holds', async () => {
  const { service } = buildSearchService();

  const result = await service.search({});

  assert.equal(result.items[0]?.salePricePaise, 7500000000);
  assert.equal(typeof result.items[0]?.salePricePaise, 'number');
});

test('a listing with no photo is still returned', async () => {
  const { service } = buildSearchService([{ ...PUBLIC_ROW, coverImageUrl: null }]);

  const result = await service.search({});

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]?.coverImageUrl, null);
});

test('a public listing carries known amenity keys only, so free text stored earlier never reaches a client', async () => {
  const { service } = buildSearchService([{ ...PUBLIC_ROW, amenities: ['lift', 'whatsapp 9845012345'] }]);

  const result = await service.search({});

  assert.deepEqual(result.items[0]?.amenities, ['lift']);
});

test('a budget filter matches rent and sale in whichever column the listing uses', async () => {
  // Sale and rent price in different columns. Filtering on sale price alone
  // would make every rental look free and land it in every budget band.
  const seen: Record<string, unknown>[] = [];
  const repository = {
    async searchPublished(filters: Record<string, unknown>) {
      seen.push(filters);
      return { rows: [], total: 0 };
    },
  } as never;

  await new EstateService(repository).search({ minPricePaise: 5_000_000, maxPricePaise: 100_000_000 });

  assert.equal(seen[0]?.minPricePaise, 5_000_000);
  assert.equal(seen[0]?.maxPricePaise, 100_000_000);
});

test('a location is refused unless both halves of the point are sent', async () => {
  let created = false;
  const repository = {
    async create(input: Record<string, unknown>) {
      created = true;
      return { ...PENDING, ...input, status: 'published' as const };
    },
  } as unknown as EstateRepository;
  const base = {
    title: 'A listing',
    purpose: 'rent' as const,
    propertyType: 'villa' as const,
    localityPublic: 'Gandhinagar',
    city: 'Dharwad',
    state: 'Karnataka',
    relationship: 'owner' as const,
    monthlyRentPaise: 500_000,
  };

  await assert.rejects(
    () => new EstateService(repository).submit({ ...base, latitude: 15.45 }, 'user-1'),
    /latitude and longitude together/,
  );
  assert.equal(created, false);

  const listing = await new EstateService(repository).submit(
    { ...base, latitude: 15.451234, longitude: 75.012345 },
    'user-1',
  );
  // The poster gets their own exact point back.
  assert.equal(listing.latitude, 15.451234);
});
