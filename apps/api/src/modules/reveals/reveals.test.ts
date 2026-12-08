import assert from 'node:assert/strict';
import test from 'node:test';

import { FREE_MONTHLY_REVEALS, RevealsService } from './reveals.service.js';
import { startOfMonth } from '../../platform/time/month.js';

const LISTING = { code: 'prp-900', name: '3 BHK near Gokul Road', ownerUserId: 'owner-1' };
const PHONE = '+919845012345';

const NO_BLOCKS = { isBlocked: async () => false, blockedBy: async () => [] };

function buildService(
  options: {
    used?: number;
    existing?: boolean;
    subject?: typeof LISTING | null;
    phone?: string | null;
    owned?: { listing: string[]; provider: string[]; project?: string[] };
  } = {},
) {
  let used = options.used ?? 0;
  const spent: unknown[] = [];
  const asked: { phoneOf?: string; receivedWith?: unknown } = {};

  const directory = (type: 'listing' | 'provider' | 'project') => ({
    async findContactSubject() {
      return options.subject === undefined ? LISTING : options.subject;
    },
    async listCodesPostedBy() {
      return options.owned?.[type] ?? [];
    },
  });

  const repository = {
    async findPhone(userId: string) {
      asked.phoneOf = userId;
      return options.phone === undefined ? PHONE : options.phone;
    },
    async listReceived(_ownerUserId: string, owned: unknown) {
      asked.receivedWith = owned;
      return [];
    },
    async listReceivedEnquiries() {
      return [];
    },
    async findExisting() {
      return options.existing ? { phone: PHONE, revealedAt: new Date() } : null;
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

  const subjects = { listing: directory('listing'), provider: directory('provider'), project: directory('project') };

  return {
    service: new RevealsService(repository as never, subjects, undefined, NO_BLOCKS),
    spent: () => spent,
    asked,
  };
}

test('gives out the number and spends one reveal', async () => {
  const { service, spent, asked } = buildService();

  const revealed = await service.reveal({
    userId: 'user-1',
    subjectType: 'listing',
    subjectCode: 'prp-900',
  });

  assert.equal(revealed.phone, PHONE);
  assert.equal(asked.phoneOf, 'owner-1', 'the number is the poster’s, not the asker’s');
  assert.equal(revealed.revealsRemaining, FREE_MONTHLY_REVEALS - 1);
  assert.equal(spent().length, 1);
});

test('a poster with no phone on record is not found, and spends nothing', async () => {
  const { service, spent } = buildService({ phone: null });

  await assert.rejects(
    () => service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'prp-900' }),
    /no longer available/i,
  );
  assert.equal(spent().length, 0);
});

test('an owner who posts nothing has no leads', async () => {
  const { service, asked } = buildService();

  assert.deepEqual(await service.received('owner-1'), []);
  assert.deepEqual(asked.receivedWith, { listing: [], provider: [], project: [] });
});

test('leads are matched on what the owner posts in both directories', async () => {
  const { service, asked } = buildService({
    owned: { listing: ['PROP-1'], provider: ['SRV-1', 'SRV-2'] },
  });

  await service.received('owner-1');

  assert.deepEqual(asked.receivedWith, { listing: ['PROP-1'], provider: ['SRV-1', 'SRV-2'], project: [] });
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
  assert.equal(revealed.phone, PHONE);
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
    '2026-07-31T18:30:00.000Z', // midnight on 1 August in India
  );
});

test('refuses to reveal your own listing, and spends nothing', async () => {
  const { service, spent } = buildService();

  await assert.rejects(
    () => service.reveal({ userId: 'owner-1', subjectType: 'listing', subjectCode: 'prp-900' }),
    /This is your own listing/,
  );
  assert.equal(spent().length, 0);
});

test('refuses to reveal your own business, too', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.reveal({ userId: 'owner-1', subjectType: 'provider', subjectCode: 'prp-900' }),
    /This is your own business/,
  );
});
