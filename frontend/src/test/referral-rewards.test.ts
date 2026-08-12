import { beforeEach, describe, expect, it } from 'vitest';
import { ReferralService } from '../features/referral/referralService';
import { DEMO_AGENT_CODE } from '../features/referral/referralFixtures';
import { POINTS_PER_APPROVED_LISTING } from '../features/referral/types';

const APPROVED = DEMO_AGENT_CODE; // Rajesh — approved, unblocked
const BLOCKED = 'BNB-PRI-2290'; // approved but redemption blocked
const PENDING = 'BNB-ANI-5531'; // not yet approved
const REMOVED = 'BNB-SUN-7104'; // removed by admin

/** Someone quotes `code` on their listing, and it is approved. */
function earn(listingId: string, code: string | null = APPROVED, userId = `user-${listingId}`) {
  return ReferralService.awardForApprovedListing({
    listingId,
    referralCode: code,
    postedByUserId: userId,
    postedByAgentCode: null,
  });
}

/** Push a balance to exactly `count * 400` points. */
function earnMany(count: number, code = APPROVED) {
  for (let i = 0; i < count; i += 1) {
    earn(`LST-${code}-${i}`, code, `user-many-${code}-${i}`);
  }
}

describe('Referral rewards — earning', () => {
  beforeEach(() => {
    localStorage.clear();
    ReferralService.reset();
  });

  it('credits 400 points when an approved listing quotes a valid code', () => {
    const result = earn('LST-1');

    expect(result.ok).toBe(true);
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(POINTS_PER_APPROVED_LISTING);
  });

  it('pays per listing, so the same poster earns their agent again', () => {
    const post = (listingId: string) =>
      ReferralService.awardForApprovedListing({
        listingId,
        referralCode: APPROVED,
        postedByUserId: 'user-prolific',
        postedByAgentCode: null,
      });

    expect(post('LST-1').ok).toBe(true);
    expect(post('LST-2').ok).toBe(true);
    expect(post('LST-3').ok).toBe(true);

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(1200);
  });

  it('pays regardless of whether the poster is new or established', () => {
    // The rule is deliberately blind to posting history.
    earn('LST-1', APPROVED, 'user-brand-new');
    earn('LST-2', APPROVED, 'user-brand-new');
    earn('LST-3', APPROVED, 'user-veteran');

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(1200);
  });

  it('never pays twice for the same listing', () => {
    // Not a business rule — this stops a double-clicked Approve, or a
    // re-approval after an edit, from minting a second ₹400.
    expect(earn('LST-1').ok).toBe(true);
    expect(earn('LST-1')).toEqual({ ok: false, reason: 'already_awarded' });
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(400);
  });

  it('pays nothing when no code was quoted', () => {
    expect(earn('LST-1', null)).toEqual({ ok: false, reason: 'no_referral_code' });
    expect(ReferralService.getLedger()).toHaveLength(0);
  });

  it('refuses an agent who is not approved yet', () => {
    expect(earn('LST-1', PENDING)).toEqual({ ok: false, reason: 'agent_not_approved' });
    expect(ReferralService.getBalancePoints(PENDING)).toBe(0);
  });

  it('refuses a removed agent', () => {
    expect(earn('LST-1', REMOVED)).toEqual({ ok: false, reason: 'agent_removed' });
  });

  it('refuses an unknown code', () => {
    expect(earn('LST-1', 'BNB-NOPE-0000')).toEqual({ ok: false, reason: 'unknown_code' });
  });

  it('blocks self-referral', () => {
    const result = ReferralService.awardForApprovedListing({
      listingId: 'LST-1',
      referralCode: APPROVED,
      postedByUserId: 'user-rajesh',
      postedByAgentCode: APPROVED,
    });

    expect(result).toEqual({ ok: false, reason: 'self_referral' });
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(0);
  });

  it('blocks self-referral even when the codes differ in case', () => {
    const result = ReferralService.awardForApprovedListing({
      listingId: 'LST-1',
      referralCode: APPROVED,
      postedByUserId: 'user-rajesh',
      postedByAgentCode: APPROVED.toLowerCase(),
    });

    expect(result).toEqual({ ok: false, reason: 'self_referral' });
  });

  it('accepts a code regardless of case or padding', () => {
    const result = earn('LST-1', `  ${APPROVED.toLowerCase()} `);

    expect(result.ok).toBe(true);
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(400);
  });

  it('records who posted, so an award can be traced in a dispute', () => {
    earn('LST-1', APPROVED, 'user-d');

    expect(ReferralService.getLedger(APPROVED)[0].referredUserId).toBe('user-d');
  });
});

describe('Referral rewards — reversal', () => {
  beforeEach(() => {
    localStorage.clear();
    ReferralService.reset();
  });

  it('claws points back when an approved listing is later removed', () => {
    earn('LST-1', APPROVED, 'user-a');
    earn('LST-2', APPROVED, 'user-b');

    ReferralService.reverseForListing('LST-1', 'listing found fraudulent');

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(400);
  });

  it('keeps the original entry so history survives the reversal', () => {
    earn('LST-1');
    ReferralService.reverseForListing('LST-1', 'removed');

    const ledger = ReferralService.getLedger(APPROVED);
    expect(ledger).toHaveLength(2);
    expect(ledger[0].type).toBe('earn');
    expect(ledger[1].type).toBe('reversal');
  });

  it('reverses a listing only once', () => {
    earn('LST-1');
    ReferralService.reverseForListing('LST-1', 'removed');
    ReferralService.reverseForListing('LST-1', 'removed again');

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(0);
  });

  it('lets the balance go negative when the agent already withdrew', () => {
    // A real debt, not a glitch — clamping it to zero would silently write off
    // money the platform paid out.
    earnMany(5); // 2000 points, exactly the default threshold
    ReferralService.requestWithdrawal(APPROVED);
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(0);

    ReferralService.reverseForListing(`LST-${APPROVED}-0`, 'fraud found after payout');

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(-400);
  });
});

describe('Referral rewards — withdrawal', () => {
  beforeEach(() => {
    localStorage.clear();
    ReferralService.reset();
  });

  it('refuses a withdrawal below the threshold', () => {
    earnMany(2); // 800 < 2000

    const result = ReferralService.requestWithdrawal(APPROVED);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('below_threshold');
      expect(result.balancePoints).toBe(800);
      expect(result.thresholdPoints).toBe(2000);
    }
  });

  it('allows a withdrawal once the threshold is met', () => {
    earnMany(5);

    const result = ReferralService.requestWithdrawal(APPROVED);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.request.points).toBe(2000);
  });

  it('debits at request time so the same balance cannot be withdrawn twice', () => {
    earnMany(5);
    ReferralService.requestWithdrawal(APPROVED);

    const second = ReferralService.requestWithdrawal(APPROVED);

    expect(second.ok).toBe(false);
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(0);
    expect(ReferralService.getWithdrawals(APPROVED)).toHaveLength(1);
  });

  it('honours an admin-raised threshold', () => {
    earnMany(5);
    ReferralService.setWithdrawalThreshold(5000);

    const result = ReferralService.requestWithdrawal(APPROVED);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('below_threshold');
  });

  it('blocks redemption for an agent the admin stopped, while earning continues', () => {
    earnMany(5, BLOCKED);

    const result = ReferralService.requestWithdrawal(BLOCKED);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('redemption_blocked');
    expect(ReferralService.getBalancePoints(BLOCKED)).toBe(2000);
  });

  it('honours the global redemption pause', () => {
    earnMany(5);
    ReferralService.setGlobalRedemptionPaused(true);

    const result = ReferralService.requestWithdrawal(APPROVED);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('redemption_paused');
  });

  it('stops a removed agent withdrawing but preserves their balance', () => {
    earnMany(5);
    ReferralService.setAgentRemoved(APPROVED, true);

    const result = ReferralService.requestWithdrawal(APPROVED);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('agent_removed');
    // The money they earned is still on record for a human to settle.
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(2000);
  });

  it('returns the points when an admin rejects a requested payout', () => {
    earnMany(5);
    const requested = ReferralService.requestWithdrawal(APPROVED);
    expect(ReferralService.getBalancePoints(APPROVED)).toBe(0);

    if (requested.ok) {
      ReferralService.settleWithdrawal(requested.request.id, 'rejected', 'bank details invalid');
    }

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(2000);
  });

  it('keeps the debit when an admin marks a payout paid', () => {
    earnMany(5);
    const requested = ReferralService.requestWithdrawal(APPROVED);

    if (requested.ok) ReferralService.settleWithdrawal(requested.request.id, 'paid');

    expect(ReferralService.getBalancePoints(APPROVED)).toBe(0);
    expect(ReferralService.getWithdrawals(APPROVED)[0].status).toBe('paid');
  });
});
