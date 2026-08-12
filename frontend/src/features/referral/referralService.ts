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
   * Credit the owner of `referralCode` for an approved listing.
   *
   * Call this on APPROVAL, never on submission — otherwise anyone can mint
   * ₹400 by posting junk. Awards are idempotent per listing: a double-clicked
   * Approve button, or a listing re-approved after an edit, must not pay twice.
   */
  awardForApprovedListing(params: {
    listingId: string;
    referralCode: string;
    /**
     * The poster's own referral code, or null when the poster is not an agent.
     *
     * Required, not optional, on purpose. An agent must not earn from their own
     * listings, and when this was optional the admin moderation queue simply
     * omitted it — so the rule silently did not apply on the one path that
     * actually pays money. Making it required forces every call site to state
     * who posted, and the compiler catches anyone who forgets.
     */
    postedByAgentCode: string | null;
  }): AwardResult {
    const code = normaliseCode(params.referralCode);
    const agent = this.findAgent(code);

    if (!agent) return { ok: false, reason: 'unknown_code' };
    if (agent.isRemoved) return { ok: false, reason: 'agent_removed' };
    if (!agent.isApproved) return { ok: false, reason: 'agent_not_approved' };

    if (params.postedByAgentCode && normaliseCode(params.postedByAgentCode) === code) {
      return { ok: false, reason: 'self_referral' };
    }

    const ledger = this.getLedger();
    const alreadyPaid = ledger.some(
      (e) => e.type === 'earn' && e.listingId === params.listingId && e.agentCode === code,
    );
    if (alreadyPaid) return { ok: false, reason: 'already_awarded' };

    const entry: ReferralLedgerEntry = {
      id: `led_${params.listingId}_${ledger.length + 1}`,
      agentCode: code,
      type: 'earn',
      points: POINTS_PER_APPROVED_LISTING,
      listingId: params.listingId,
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
    for (const key of [LEDGER_KEY, AGENTS_KEY, SETTINGS_KEY, WITHDRAWALS_KEY]) {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  },
};
