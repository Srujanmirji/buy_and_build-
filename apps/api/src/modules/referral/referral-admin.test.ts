import assert from 'node:assert/strict';
import { test } from 'node:test';

import { IdentityService } from '../identity/identity.service.js';
import type { IdentityRepository } from '../identity/identity.repository.js';
import type { ReferralRepository } from './referral.repository.js';
import { ReferralService } from './referral.service.js';

const PENDING = {
  agentCode: 'BNBASHA1',
  id: '77777777-7777-4777-8777-777777777777',
  points: 2400,
  status: 'requested' as const,
};

function buildAdminService(pending: typeof PENDING | null = PENDING) {
  const calls: {
    refund?: { agentCode: string; points: number } | null;
    settledBy?: string;
    status?: string;
  } = {};

  const repository = {
    async findPendingWithdrawal() {
      return pending;
    },
    async settleWithdrawal(
      _id: string,
      status: 'paid' | 'rejected',
      settledBy: string,
      note: string | undefined,
      refund: { agentCode: string; points: number } | null,
    ) {
      calls.status = status;
      calls.settledBy = settledBy;
      calls.refund = refund;
      return {
        id: PENDING.id,
        points: PENDING.points,
        status,
        note: note ?? null,
        requestedAt: new Date('2026-08-17T12:00:00Z'),
        settledAt: new Date('2026-08-17T13:00:00Z'),
      };
    },
    async updateAgent(code: string) {
      return code === 'BNBASHA1'
        ? {
            agentName: 'Asha',
            approvedListings: 6,
            balancePoints: 0,
            code,
            isApproved: true,
            isRedemptionBlocked: true,
            isRemoved: false,
            lifetimeEarnedPoints: 2400,
          }
        : null;
    },
  } as unknown as ReferralRepository;

  return { calls, service: new ReferralService(repository) };
}

function buildIdentity(role: 'buyer' | 'agent' | 'admin') {
  const repository = {
    async findUserBySessionToken() {
      return {
        buyerRole: null,
        disabledAt: null,
        fullName: 'Someone',
        id: 'user-1',
        isOnboarded: true,
        phone: '+919845012345',
        role,
        sessionCreatedAt: new Date(),
      };
    },
  } as unknown as IdentityRepository;

  return new IdentityService(repository, async () => '+919845012345');
}

test('a buyer cannot reach an admin action', async () => {
  await assert.rejects(
    () => buildIdentity('buyer').requireAdmin('a-valid-session'),
    /requires an administrator/,
  );
});

test('an agent cannot reach an admin action either', async () => {
  // The obvious escalation: an agent settling their own withdrawal as paid.
  await assert.rejects(
    () => buildIdentity('agent').requireAdmin('a-valid-session'),
    /requires an administrator/,
  );
});

test('an admin can', async () => {
  const user = await buildIdentity('admin').requireAdmin('a-valid-session');
  assert.equal(user.role, 'admin');
});

test('an unauthenticated caller is refused before the role is even considered', async () => {
  await assert.rejects(() => buildIdentity('admin').requireAdmin(undefined), /Sign in to continue/);
});

test('paying a withdrawal does not return the points', async () => {
  const { calls, service } = buildAdminService();

  const settled = await service.settleWithdrawal(
    PENDING.id,
    { status: 'paid', transferReference: 'UTR123456789' },
    'admin-1',
  );

  assert.equal(settled.status, 'paid');
  assert.equal(calls.refund, null);
  assert.equal(calls.settledBy, 'admin-1');
});

test('rejecting a withdrawal returns the points to the agent', async () => {
  // Without this the agent loses the balance entirely: the debit was written
  // when they requested it, so a rejection that only flips a status quietly
  // keeps their money.
  const { calls, service } = buildAdminService();

  const settled = await service.settleWithdrawal(
    PENDING.id,
    { status: 'rejected', note: 'Bank details missing' },
    'admin-1',
  );

  assert.equal(settled.status, 'rejected');
  assert.deepEqual(calls.refund, { agentCode: 'BNBASHA1', points: 2400 });
});

test('an already-settled withdrawal cannot be settled twice', async () => {
  const { service } = buildAdminService(null);

  await assert.rejects(
    () =>
      service.settleWithdrawal(
        PENDING.id,
        { status: 'paid', transferReference: 'UTR123456789' },
        'admin-1',
      ),
    /may already be settled/,
  );
});

test('updating an unknown agent is a 404, not a silent no-op', async () => {
  const { service } = buildAdminService();

  await assert.rejects(
    () => service.updateAgent('NOSUCH01', { isRemoved: true }, 'admin-1'),
    /No referral agent with code NOSUCH01/,
  );
});
