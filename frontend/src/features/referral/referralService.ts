import { DEFAULT_REFERRAL_AGENTS, DEFAULT_REFERRAL_SETTINGS } from './referralFixtures';
import {
  POINTS_PER_APPROVED_LISTING,
  type AwardResult,
  type ReferralAgent,
  type ReferralLedgerEntry,
  type ReferralSettings,
  type WithdrawalRequest,
  type WithdrawalResult,
} from './types';

const LEDGER_KEY = 'buybuild_referral_ledger_v1';
const AGENTS_KEY = 'buybuild_referral_agents_v1';
const SETTINGS_KEY = 'buybuild_referral_settings_v1';
const WITHDRAWALS_KEY = 'buybuild_referral_withdrawals_v1';
const REFERRED_USERS_KEY = 'buybuild_referral_users_v1';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable; the caller's in-memory result still stands for
    // this page. Nothing here is the system of record — the backend will be.
  }
}

/** Normalises user-typed codes: case and stray spaces should not matter. */
export function normaliseCode(code: string): string {
  return code.trim().toUpperCase();
}

export const ReferralService = {
  // ---------------------------------------------------------------- reads

  getSettings(): ReferralSettings {
    return load(SETTINGS_KEY, DEFAULT_REFERRAL_SETTINGS);
  },

  getAgents(): ReferralAgent[] {
    return load(AGENTS_KEY, DEFAULT_REFERRAL_AGENTS);
  },

  findAgent(code: string): ReferralAgent | undefined {
    const wanted = normaliseCode(code);
    return this.getAgents().find((a) => a.code === wanted);
  },

  getLedger(agentCode?: string): ReferralLedgerEntry[] {
    const all = load<ReferralLedgerEntry[]>(LEDGER_KEY, []);
    if (!agentCode) return all;
    const wanted = normaliseCode(agentCode);
    return all.filter((e) => e.agentCode === wanted);
  },

  /** Balance is always derived from the ledger, never stored. */
  getBalancePoints(agentCode: string): number {
    return this.getLedger(agentCode).reduce((sum, e) => sum + e.points, 0);
  },

  /** Lifetime gross earnings, ignoring withdrawals — for the dashboard. */
  getLifetimeEarnedPoints(agentCode: string): number {
    return this.getLedger(agentCode)
      .filter((e) => e.type === 'earn')
      .reduce((sum, e) => sum + e.points, 0);
  },

  getWithdrawals(agentCode?: string): WithdrawalRequest[] {
    const all = load<WithdrawalRequest[]>(WITHDRAWALS_KEY, []);
    if (!agentCode) return all;
    const wanted = normaliseCode(agentCode);
    return all.filter((w) => w.agentCode === wanted);
  },

  // --------------------------------------------------------------- earning

  /**
   * Credit the agent whose code was quoted on an approved listing.
   *
   * The rule: the code is asked on the listing form, and every approved
   * listing quoting a valid code pays 400 points. It does not matter whether
   * the poster is new to the platform or has listed a hundred times before.
   *
   * Call it on APPROVAL, never on submission — paying on submission would let
   * anyone mint ₹400 by posting junk. A human already gates every listing, so
   * moderation is the control point.
   *
   * Awards are idempotent per listing, so a double-clicked Approve or a
   * re-approval after an edit cannot pay twice. That is a safety property, not
   * a business rule: the business rule genuinely is once per listing.
   */
  awardForApprovedListing(params: {
    listingId: string;
    /** The code quoted on the listing, or null if none was given. */
    referralCode: string | null;
    /**
     * Who posted it. Required, not optional, on purpose: when the
     * self-referral check took an optional argument, the admin moderation
     * queue simply omitted it, so the rule silently did not apply on the one
     * path that actually pays money. Requiring it makes the compiler catch it.
     */
    postedByUserId: string;
    /** The poster's own agent code, when the poster is themselves an agent. */
    postedByAgentCode: string | null;
  }): AwardResult {
    if (!params.referralCode?.trim()) return { ok: false, reason: 'no_referral_code' };

    const code = normaliseCode(params.referralCode);
    const agent = this.findAgent(code);

    if (!agent) return { ok: false, reason: 'unknown_code' };
    if (agent.isRemoved) return { ok: false, reason: 'agent_removed' };
    if (!agent.isApproved) return { ok: false, reason: 'agent_not_approved' };

    if (params.postedByAgentCode && normaliseCode(params.postedByAgentCode) === code) {
      return { ok: false, reason: 'self_referral' };
    }

    const ledger = this.getLedger();
    const alreadyPaid = ledger.some((e) => e.type === 'earn' && e.listingId === params.listingId);
    if (alreadyPaid) return { ok: false, reason: 'already_awarded' };

    const entry: ReferralLedgerEntry = {
      id: `led_${params.listingId}_${ledger.length + 1}`,
      agentCode: code,
      type: 'earn',
      points: POINTS_PER_APPROVED_LISTING,
      listingId: params.listingId,
      referredUserId: params.postedByUserId,
      createdAt: new Date().toISOString(),
      note: `Approved listing ${params.listingId}`,
    };

    save(LEDGER_KEY, [...ledger, entry]);
    return { ok: true, entry };
  },

  /**
   * Claw back an award when an approved listing is later rejected or removed.
   *
   * Appends a negative entry rather than deleting the original, so the history
   * survives. A balance can legitimately go negative here if the agent already
   * withdrew — that is a real debt, not a bug, and must not be clamped to zero.
   */
  reverseForListing(listingId: string, reason: string): ReferralLedgerEntry | null {
    const ledger = this.getLedger();
    const original = ledger.find((e) => e.type === 'earn' && e.listingId === listingId);
    if (!original) return null;

    const alreadyReversed = ledger.some((e) => e.type === 'reversal' && e.listingId === listingId);
    if (alreadyReversed) return null;

    const entry: ReferralLedgerEntry = {
      id: `led_rev_${listingId}_${ledger.length + 1}`,
      agentCode: original.agentCode,
      type: 'reversal',
      points: -original.points,
      listingId,
      createdAt: new Date().toISOString(),
      note: `Reversed: ${reason}`,
    };

    save(LEDGER_KEY, [...ledger, entry]);
    return entry;
  },

  // ------------------------------------------------------------ withdrawal

  canWithdraw(agentCode: string): WithdrawalResult {
    const code = normaliseCode(agentCode);
    const settings = this.getSettings();
    const balancePoints = this.getBalancePoints(code);
    const thresholdPoints = settings.withdrawalThresholdPoints;
    const agent = this.findAgent(code);

    if (!agent) {
      return { ok: false, reason: 'unknown_code', balancePoints, thresholdPoints };
    }
    if (agent.isRemoved) {
      return { ok: false, reason: 'agent_removed', balancePoints, thresholdPoints };
    }
    if (settings.isRedemptionPausedGlobally) {
      return { ok: false, reason: 'redemption_paused', balancePoints, thresholdPoints };
    }
    if (agent.isRedemptionBlocked) {
      return { ok: false, reason: 'redemption_blocked', balancePoints, thresholdPoints };
    }
    if (balancePoints < thresholdPoints) {
      return { ok: false, reason: 'below_threshold', balancePoints, thresholdPoints };
    }

    return {
      ok: true,
      request: {
        id: 'preview',
        agentCode: code,
        points: balancePoints,
        status: 'requested',
        requestedAt: new Date().toISOString(),
      },
    };
  },

  /** Withdraws the full available balance once every gate passes. */
  requestWithdrawal(agentCode: string): WithdrawalResult {
    const gate = this.canWithdraw(agentCode);
    if (!gate.ok) return gate;

    const code = normaliseCode(agentCode);
    const balancePoints = this.getBalancePoints(code);
    const ledger = this.getLedger();
    const withdrawals = this.getWithdrawals();

    const request: WithdrawalRequest = {
      id: `wd_${withdrawals.length + 1}_${code}`,
      agentCode: code,
      points: balancePoints,
      status: 'requested',
      requestedAt: new Date().toISOString(),
    };

    // Debit the ledger at request time, not at payout, so the same balance
    // cannot be requested twice while the first request is pending.
    const debit: ReferralLedgerEntry = {
      id: `led_wd_${withdrawals.length + 1}`,
      agentCode: code,
      type: 'withdrawal',
      points: -balancePoints,
      createdAt: request.requestedAt,
      note: `Withdrawal requested (${request.id})`,
    };

    save(LEDGER_KEY, [...ledger, debit]);
    save(WITHDRAWALS_KEY, [...withdrawals, request]);
    return { ok: true, request };
  },

  // ----------------------------------------------------------------- admin

  setWithdrawalThreshold(points: number): ReferralSettings {
    const next = { ...this.getSettings(), withdrawalThresholdPoints: Math.max(0, points) };
    save(SETTINGS_KEY, next);
    return next;
  },

  setGlobalRedemptionPaused(isPaused: boolean): ReferralSettings {
    const next = { ...this.getSettings(), isRedemptionPausedGlobally: isPaused };
    save(SETTINGS_KEY, next);
    return next;
  },

  setAgentRedemptionBlocked(agentCode: string, isBlocked: boolean): ReferralAgent[] {
    const code = normaliseCode(agentCode);
    const next = this.getAgents().map((a) =>
      a.code === code ? { ...a, isRedemptionBlocked: isBlocked } : a,
    );
    save(AGENTS_KEY, next);
    return next;
  },

  /**
   * Remove an agent from the programme.
   *
   * Deliberately keeps their ledger intact and their balance visible. Deleting
   * the history of money someone earned is how disputes become unanswerable;
   * settling what is owed is a decision for a human, not a side effect of a
   * button. They simply stop earning and cannot withdraw.
   */
  setAgentRemoved(agentCode: string, isRemoved: boolean): ReferralAgent[] {
    const code = normaliseCode(agentCode);
    const next = this.getAgents().map((a) => (a.code === code ? { ...a, isRemoved } : a));
    save(AGENTS_KEY, next);
    return next;
  },

  settleWithdrawal(id: string, status: 'paid' | 'rejected', note?: string): WithdrawalRequest[] {
    const withdrawals = this.getWithdrawals();
    const target = withdrawals.find((w) => w.id === id);
    if (!target || target.status !== 'requested') return withdrawals;

    const next = withdrawals.map((w) =>
      w.id === id ? { ...w, status, note, settledAt: new Date().toISOString() } : w,
    );
    save(WITHDRAWALS_KEY, next);

    // A rejected payout returns the points; a paid one keeps the debit.
    if (status === 'rejected') {
      const ledger = this.getLedger();
      save(LEDGER_KEY, [
        ...ledger,
        {
          id: `led_refund_${id}`,
          agentCode: target.agentCode,
          type: 'earn',
          points: target.points,
          createdAt: new Date().toISOString(),
          note: `Withdrawal ${id} rejected — points returned`,
        },
      ]);
    }

    return next;
  },

  /** Test/demo helper. */
  reset(): void {
    for (const key of [LEDGER_KEY, AGENTS_KEY, SETTINGS_KEY, WITHDRAWALS_KEY, REFERRED_USERS_KEY]) {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  },
};
