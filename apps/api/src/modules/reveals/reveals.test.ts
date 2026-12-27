import assert from 'node:assert/strict';
import test from 'node:test';

import { RevealsService } from './reveals.service.js';

/** The allowance these tests run with, as if an admin had set it. */
const MEMBER_MONTHLY_REVEALS = 50;
const FREE_MONTHLY_REVEALS = 5;
import { startOfMonth } from '../../platform/time/month.js';

const LISTING = { code: 'prp-900', name: '3 BHK near Gokul Road', ownerUserId: 'owner-1' };
const PHONE = '+919845012345';

const NO_BLOCKS = { isBlocked: async () => false as const, blockedBy: async () => [] };

function buildService(
  options: {
    used?: number;
    existing?: boolean;
    subject?: (typeof LISTING & { secondaryPhone?: string | null; shareWithAgents?: boolean }) | null;
    phone?: string | null;
    professional?: boolean;
    ownerHasPlan?: boolean;
    owned?: { listing: string[]; provider: string[]; project?: string[] };
  } = {},
) {
  let used = options.used ?? 0;
  const spent: unknown[] = [];
  const asked: { phoneOf?: string; receivedWith?: unknown; existing?: boolean } = {};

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
      asked.existing = true;
      return options.existing ? { phone: PHONE, revealedAt: new Date() } : null;
    },
    async countThisMonth() {
      return used;
    },
    async listForUser() {
      return [];
    },
    async spend(input: { monthlyQuota: number; isFree?: boolean }) {
      spent.push(input);
      if (input.isFree) return { ok: true as const, used };
      if (used >= input.monthlyQuota) return { ok: false as const, used };
      used += 1;
      return { ok: true as const, used };
    },
  };

  const subjects = { listing: directory('listing'), provider: directory('provider'), project: directory('project') };

  return {
    service: new RevealsService(repository as never, subjects, undefined, NO_BLOCKS, {
      isRegisteredProfessional: async () => options.professional ?? false,
    }, { monthlyRevealAllowance: async (userId: string) => (userId === 'member-1' ? MEMBER_MONTHLY_REVEALS : FREE_MONTHLY_REVEALS),
      ownerGivesFree: async (ownerUserId: string) => (options.ownerHasPlan ?? false) && ownerUserId === 'owner-1' }),
    spent: () => spent,
    asked,
  };
}

test('a paying member is given their own allowance, everyone else the free one', async () => {
  const { service, spent } = buildService();

  assert.equal((await service.allowance('member-1')).monthlyQuota, MEMBER_MONTHLY_REVEALS);
  assert.equal((await service.allowance('user-1')).monthlyQuota, FREE_MONTHLY_REVEALS);

  await service.reveal({ userId: 'member-1', subjectType: 'listing', subjectCode: 'prp-900' });
  assert.deepEqual(spent(), [{ ...(spent()[0] as object), monthlyQuota: MEMBER_MONTHLY_REVEALS }]);
});

test('an owner with the owner plan gives the number free: recorded, never counted, and open when the asker is out of reveals', async () => {
  const { service, spent } = buildService({ ownerHasPlan: true, used: FREE_MONTHLY_REVEALS });

  const revealed = await service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'prp-900' });

  assert.equal(revealed.phone, PHONE);
  assert.equal((spent()[0] as { isFree: boolean }).isFree, true);
  assert.equal(revealed.revealsRemaining, 0, 'their own allowance is untouched, not topped up');
});

test('without the owner plan every reveal counts, and an asker out of reveals is refused', async () => {
  const { service, spent } = buildService({ used: FREE_MONTHLY_REVEALS });

  await assert.rejects(
    () => service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'prp-900' }),
    /used all/i,
  );
  assert.equal((spent()[0] as { isFree: boolean }).isFree, false);
});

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

  assert.deepEqual(await service.allowance('user-1', new Date('2026-12-20T10:00:00Z')), {
    monthlyQuota: FREE_MONTHLY_REVEALS,
    revealsRemaining: 2,
    resetsAt: '2026-12-31T18:30:00.000Z',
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

test('refuses to reveal your own project, and calls it a project', async () => {
  const { service, spent } = buildService();

  await assert.rejects(service.reveal({ userId: 'owner-1', subjectType: 'project', subjectCode: 'prp-900' }), {
    code: 'OWN_SUBJECT',
    message: /This is your own project\./,
  });
  assert.equal(spent().length, 0);
});

test('an owner who turns agents away refuses a registered professional before any reveal is spent', async () => {
  const { service, spent, asked } = buildService({
    subject: { ...LISTING, shareWithAgents: false },
    professional: true,
  });

  await assert.rejects(service.reveal({ userId: 'agent-1', subjectType: 'listing', subjectCode: 'prp-900' }), {
    code: 'OWNER_PREFERS_NO_AGENTS',
  });
  assert.equal(asked.existing, true, 'an earlier reveal is looked for first');
  assert.equal(spent().length, 0);
});

test('a listing\'s second number is spent with the main one and returned', async () => {
  const { service, spent } = buildService({ subject: { ...LISTING, secondaryPhone: '+919900011122' } });

  const revealed = await service.reveal({ userId: 'user-1', subjectType: 'listing', subjectCode: 'prp-900' });

  assert.equal(revealed.secondaryPhone, '+919900011122');
  assert.equal((spent()[0] as { secondaryPhone?: string }).secondaryPhone, '+919900011122');
});

for (const subjectType of ['project', 'provider'] as const) {
  test(`a ${subjectType} has no second number and no agent rule, even if its directory sends them`, async () => {
    const { service, spent } = buildService({
      professional: true,
      subject: { ...LISTING, shareWithAgents: false, secondaryPhone: '+919900011122' },
    });

    const revealed = await service.reveal({ userId: 'agent-1', subjectType, subjectCode: 'prp-900' });

    assert.ok(!('secondaryPhone' in revealed));
    assert.equal((spent()[0] as { secondaryPhone: string | null }).secondaryPhone, null);
  });
}
