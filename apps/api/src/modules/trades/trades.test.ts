import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { TradesRepository } from './trades.repository.js';
import { TradesService } from './trades.service.js';

const ROW = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-2026-000001',
  businessName: 'Hubli Plumbing & Sanitary Works',
  category: 'plumbers' as const,
  about: '',
  locality: 'Deshpande Nagar',
  city: 'Hubballi',
  pincode: '580029',
  experienceYears: 12,
  projectsCompleted: 300,
  ratingSum: 192,
  ratingCount: 40,
  isVerified: false,
  publishedAt: new Date('2026-08-18T10:00:00Z'),
};

function buildService(overrides: Record<string, unknown> = {}) {
  const seen: { input?: Record<string, unknown> } = {};
  const repository = {
    async findByOwnerAndCategory() {
      return null;
    },
    async create(input: Record<string, unknown>) {
      seen.input = input;
      return ROW;
    },
    async searchPublished() {
      return { rows: [ROW], total: 1 };
    },
    async findPublishedByCode() {
      return ROW;
    },
    async countRecentInterest() {
      return new Map<string, number>();
    },
    ...overrides,
  } as unknown as TradesRepository;

  return { service: new TradesService(repository), seen };
}

test('the average rating is derived, and rounded to one decimal', async () => {
  // 192/40 = 4.8. Storing an average lets it drift from the counts behind it.
  const { service } = buildService();

  const result = await service.search({});

  assert.equal(result.items[0]?.averageRating, 4.8);
});

test('an unrated business reports no rating rather than zero', async () => {
  // Zero renders as zero stars, which reads as "rated badly" rather than
  // "nobody has rated them" — unfair to a business that just joined.
  const { service } = buildService({
    async searchPublished() {
      return { rows: [{ ...ROW, ratingSum: 0, ratingCount: 0 }], total: 1 };
    },
  });

  const result = await service.search({});

  assert.equal(result.items[0]?.averageRating, null);
});

test('a business cannot list itself as verified or pre-rated', async () => {
  // The failure this guards: a listing that claims a check nobody performed.
  const { service, seen } = buildService();

  await service.list(
    {
      businessName: 'Sneaky Trades',
      category: 'plumbers',
      locality: 'X',
      city: 'Hubballi',
      pincode: '580029',
      isVerified: true,
      ratingSum: 5000,
      ratingCount: 1000,
      listingCode: 'SRV-2026-999999',
    } as never,
    'user-1',
  );

  const input = seen.input ?? {};
  assert.equal('isVerified' in input, false, "verification is not the applicant's to claim");
  assert.equal('ratingSum' in input, false);
  assert.equal('listingCode' in input, false, 'the code is generated, never supplied');
  assert.equal(input.postedByUserId, 'user-1', 'owner comes from the session');
});

test('the owner comes from the session even when the body names someone else', async () => {
  const { service, seen } = buildService();

  await service.list(
    {
      businessName: 'X',
      category: 'plumbers',
      locality: 'X',
      city: 'Hubballi',
      pincode: '580029',
      postedByUserId: 'somebody-else',
    } as never,
    'user-1',
  );

  assert.equal(seen.input?.postedByUserId, 'user-1');
});

test('a city and pincode are enough to list a service when no area is selected', async () => {
  const { service, seen } = buildService();
  await service.list(
    { businessName: 'Plumbing Works', category: 'plumbers', city: 'Hubballi', pincode: '580029' },
    'user-1',
  );
  assert.equal(seen.input?.locality, '');
  assert.equal(seen.input?.projectsCompleted, undefined);
});

test('one business per person per trade', async () => {
  // Without this, one account can fill the directory for a whole trade.
  const { service } = buildService({
    async findByOwnerAndCategory() {
      return { listingCode: 'SRV-2026-000001' };
    },
  });

  await assert.rejects(
    () =>
      service.list(
        { businessName: 'Second one', category: 'plumbers', locality: 'X', city: 'Hubballi', pincode: '580029' },
        'user-1',
      ),
    /already list a business in this trade/,
  );
});

test('a phone number, email or link in the name or about line is refused, not saved', async () => {
  // Contact access is how a professional's number is revealed. Typed into the
  // listing, it would reach every visitor without it.
  const { service, seen } = buildService();
  const listing = { category: 'plumbers' as const, locality: 'X', city: 'Hubballi', pincode: '580029' };

  for (const input of [
    { ...listing, businessName: 'Ravi Plumbing 98450 12345' },
    { ...listing, businessName: 'Ravi Plumbing', about: 'Mail me at ravi@gmail.com' },
    { ...listing, businessName: 'Ravi Plumbing', about: 'WhatsApp me for a quote' },
    { ...listing, businessName: 'ravi-plumbing.in' },
  ]) {
    await assert.rejects(() => service.list(input, 'user-1'), /Leave out phone numbers/);
  }
  assert.equal(seen.input, undefined);

  await service.list({ ...listing, businessName: 'Sai 24x7 Plumbing Works' }, 'user-1');
  // A fresh read: the assert above narrowed seen.input to undefined.
  const after: { input?: Record<string, unknown> } = seen;
  assert.equal(after.input?.businessName, 'Sai 24x7 Plumbing Works');
});

test('a listed business is not a verified one', async () => {
  const { service } = buildService();

  const listed = await service.list(
    { businessName: 'X', category: 'plumbers', locality: 'X', city: 'Hubballi', pincode: '580029' },
    'user-1',
  );

  assert.equal(listed.isVerified, false, 'publishing is not vouching');
});

test('a new listing without a pincode is refused, so none is posted that its district cannot find', async () => {
  const { service, seen } = buildService();

  await assert.rejects(
    () => service.list({ businessName: 'Ravi Works', category: 'plumbers', city: 'Kundgol' }, 'user-1'),
    { code: 'PINCODE_REQUIRED', statusCode: 400 },
  );
  assert.equal(seen.input, undefined);
});
