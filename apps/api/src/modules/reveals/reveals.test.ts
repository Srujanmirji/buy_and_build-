import assert from 'node:assert/strict';
import test from 'node:test';

import { FREE_MONTHLY_REVEALS, RevealsService } from './reveals.service.js';
import { startOfMonth } from '../../platform/time/month.js';

const LISTING = { code: 'prp-900', name: '3 BHK near Gokul Road', phone: '+919845012345' };

function buildService(options: { used?: number; existing?: boolean; subject?: typeof LISTING | null } = {}) {
  let used = options.used ?? 0;
  const spent: unknown[] = [];

  const repository = {
    async findListingSubject() {
      return options.subject === undefined ? LISTING : options.subject;
    },
    async findProviderSubject() {
      return options.subject === undefined ? LISTING : options.subject;
    },
    async findExisting() {
      return options.existing ? { phone: LISTING.phone, revealedAt: new Date() } : null;
    },
    async countThisMonth() {
      return used;
    },
    async listForUser() {
      return [];
    },
    async spend(input: { monthlyQuota: number }) {
      spent.push(input);
      if (used >= input.monthlyQuota) return { ok: false as const, used };
      used += 1;
      return { ok: true as const, used };
    },
  };

  return { service: new RevealsService(repository as never), spent: () => spent };
}

test('gives out the number and spends one reveal', async () => {
  const { service, spent } = buildService();

  const revealed = await service.reveal({
    userId: 'user-1',
    subjectType: 'listing',
    subjectCode: 'prp-900',
  });

  assert.equal(revealed.phone, '+919845012345');
  assert.equal(revealed.revealsRemaining, FREE_MONTHLY_REVEALS - 1);
  assert.equal(spent().length, 1);
});

test('re-opening something already revealed costs nothing', async () => {
  // The number was already disclosed. Charging again would be charging twice
  // for one disclosure.
  const { service, spent } = buildService({ existing: true, used: 2 });

  const revealed = await service.reveal({
    userId: 'user-1',
    subjectType: 'listing',
    subjectCode: 'prp-900',
  });

  assert.equal(revealed.wasAlreadyRevealed, true);
  assert.equal(revealed.phone, '+919845012345');
  assert.equal(revealed.revealsRemaining, FREE_MONTHLY_REVEALS - 2, 'must not spend another');
  assert.equal(spent().length, 0);
});

test('refuses once the month is used up, without disclosing the number', async () => {
  const { service } = buildService({ used: FREE_MONTHLY_REVEALS });

  await assert.rejects(
    () => service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'prp-900' }),
    /all 5 contact reveals/i,
  );
});

test('will not reveal the owner of a listing that is not published', async () => {
  // A draft, a rejected listing or one taken down is not something whose owner
  // agreed to be contacted about.
  const { service } = buildService({ subject: null });

  await assert.rejects(
    () => service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'prp-900' }),
    /no longer available/i,
  );
});

test('answers unknown and unpublished the same way', async () => {
  // Told apart, the difference is a way to probe for listings that are not
  // public.
  const { service } = buildService({ subject: null });

  await assert.rejects(
    () => service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'does-not-exist' }),
    /no longer available/i,
  );
});

test('refuses a subject type it does not serve', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.reveal({ userId: 'user-1', subjectType: 'user', subjectCode: 'prp-900' }),
    /listing or a provider/i,
  );
});

test('reports the allowance left', async () => {
  const { service } = buildService({ used: 3 });

  assert.deepEqual(await service.allowance('user-1'), {
    monthlyQuota: FREE_MONTHLY_REVEALS,
    revealsRemaining: 2,
  });
});

test('never reports a negative allowance', async () => {
  const { service } = buildService({ used: 9 });

  assert.equal((await service.allowance('user-1')).revealsRemaining, 0);
});

test('the month starts at the first, not thirty days ago', async () => {
  // A rolling window would let someone who spent five on the 31st spend five
  // more on the 1st and still be inside "the last 30 days".
  assert.equal(
    startOfMonth(new Date('2026-08-22T13:45:00Z')).toISOString(),
    '2026-08-01T00:00:00.000Z',
  );
});
