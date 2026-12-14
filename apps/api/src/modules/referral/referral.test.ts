import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentBalance, ReferralRepository } from './referral.repository.js';
import { ReferralService, withdrawalBlockedReason } from './referral.service.js';

const AGENT: AgentBalance = {
  agentName: 'Asha Agent',
  hasPayoutAccount: true,
  approvedListings: 6,
  balancePoints: 2400,
  code: 'BNBASHA1',
  isApproved: true,
  isRedemptionBlocked: false,
  isRemoved: false,
  lifetimeEarnedPoints: 2400,
};

function buildService(
  agent: Partial<AgentBalance> | null = {},
  config = { isRedemptionPausedGlobally: false, withdrawalThresholdPoints: 2000 },
) {
  const calls: { withdrewCode?: string; withdrewPoints?: number } = {};
  const repository = {
    async findBalanceByUserId() {
      return agent === null ? null : { ...AGENT, ...agent };
    },
    async getSettings() {
      return config;
    },
    async listLedger() {
      return [];
    },
    async listWithdrawals() {
      return [];
    },
    async createWithdrawal(code: string, points: number) {
      calls.withdrewCode = code;
      calls.withdrewPoints = points;
      return {
        id: '55555555-5555-4555-8555-555555555555',
        points,
        status: 'requested' as const,
        note: null,
        requestedAt: new Date('2026-08-17T12:00:00Z'),
        settledAt: null,
      };
    },
  } as unknown as ReferralRepository;

  return { calls, service: new ReferralService(repository) };
}

test('the payout amount comes from the ledger, never from the caller', async () => {
  // requestWithdrawal takes only a user id. If an amount were ever accepted
  // from the client, that is a request to be paid whatever it asks for.
  const { calls, service } = buildService();

  await service.requestWithdrawal('user-1');

  assert.equal(calls.withdrewPoints, 2400);
  assert.equal(calls.withdrewCode, 'BNBASHA1');
  assert.equal(service.requestWithdrawal.length, 1);
});

test('a balance below the threshold cannot be withdrawn', async () => {
  const { calls, service } = buildService({ balancePoints: 1999 });

  await assert.rejects(() => service.requestWithdrawal('user-1'), /below the minimum/);
  assert.equal(calls.withdrewPoints, undefined);
});

test('a removed agent cannot withdraw and is told why', async () => {
  const { calls, service } = buildService({ isRemoved: true });

  await assert.rejects(() => service.requestWithdrawal('user-1'), /removed from the referral/);
  assert.equal(calls.withdrewPoints, undefined);
});

test('a blocked agent cannot withdraw but is told they still earn', async () => {
  const { service } = buildService({ isRedemptionBlocked: true });

  await assert.rejects(() => service.requestWithdrawal('user-1'), /still earning points/);
});

test('the global pause stops every withdrawal', async () => {
  const { calls, service } = buildService(
    {},
    { isRedemptionPausedGlobally: true, withdrawalThresholdPoints: 2000 },
  );

  await assert.rejects(() => service.requestWithdrawal('user-1'), /paused across the platform/);
  assert.equal(calls.withdrewPoints, undefined);
});

test('a non-agent account gets a 404 rather than an empty balance', async () => {
  const { service } = buildService(null);

  await assert.rejects(() => service.getSummaryForUser('user-1'), /not a referral agent/);
  await assert.rejects(() => service.requestWithdrawal('user-1'), /not a referral agent/);
});

test('blocked reasons are reported most-specific first', () => {
  // A removed agent who is also below the threshold should hear that they are
  // removed — the threshold is not the thing they can act on.
  const removedAndShort = { balancePoints: 0, isRedemptionBlocked: true, isRemoved: true, hasPayoutAccount: false };
  assert.equal(withdrawalBlockedReason(removedAndShort, 2000, true), 'agent_removed');

  assert.equal(
    withdrawalBlockedReason({ balancePoints: 0, isRedemptionBlocked: true, isRemoved: false, hasPayoutAccount: false }, 2000, true),
    'redemption_blocked',
  );
  assert.equal(
    withdrawalBlockedReason({ balancePoints: 0, isRedemptionBlocked: false, isRemoved: false, hasPayoutAccount: false }, 2000, true),
    'redemption_paused',
  );
  // Before the threshold: an agent still earning learns to add an account now.
  assert.equal(
    withdrawalBlockedReason({ balancePoints: 0, isRedemptionBlocked: false, isRemoved: false, hasPayoutAccount: false }, 2000, false),
    'no_payout_account',
  );
  assert.equal(
    withdrawalBlockedReason({ balancePoints: 0, isRedemptionBlocked: false, isRemoved: false, hasPayoutAccount: true }, 2000, false),
    'below_threshold',
  );
  assert.equal(
    withdrawalBlockedReason({ balancePoints: 2000, isRedemptionBlocked: false, isRemoved: false, hasPayoutAccount: true }, 2000, false),
    null,
  );
});

test('the summary reports the gate so the UI never has to recompute it', async () => {
  const { service } = buildService({ balancePoints: 100 });

  const summary = await service.getSummaryForUser('user-1');

  assert.equal(summary.canWithdraw, false);
  assert.equal(summary.withdrawalBlockedReason, 'below_threshold');
  assert.equal(summary.balancePoints, 100);
  assert.equal(summary.withdrawalThresholdPoints, 2000);
});
