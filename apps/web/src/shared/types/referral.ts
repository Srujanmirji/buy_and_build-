/**
 * Agent referral rewards.
 *
 * An agent shares their referral code. When someone posts a listing quoting
 * that code AND the listing is approved by moderation, the agent earns points.
 * 1 point = ₹1. Points accumulate until an admin-set threshold, then the agent
 * can request a withdrawal.
 */

export const POINTS_PER_APPROVED_LISTING = 400;

/** 1 point = ₹1 = 100 paise. Money is integer paise everywhere (AGENTS.md). */
export const PAISE_PER_POINT = 100;

export type LedgerEntryType = 'earn' | 'reversal' | 'withdrawal';

/**
 * One immutable line in an agent's points ledger.
 *
 * The ledger is append-only and `points` is signed, so a balance is always
 * `sum(points)` and never a stored number that can drift. Reversing an award
 * appends a negative entry rather than deleting the original — the history of
 * what was paid and why has to survive, especially once real money moves.
 */
export interface ReferralLedgerEntry {
  id: string;
  /** Referral code identifying whose balance this affects. */
  agentCode: string;
  type: LedgerEntryType;
  /** Signed: +400 to earn, -400 to reverse, negative for a withdrawal. */
  points: number;
  /** Set on earn/reversal so an award can be traced to its listing. */
  listingId?: string;
  /** The account that posted the listing, kept for audit and dispute trails. */
  referredUserId?: string;
  createdAt: string;
  note: string;
}

export type WithdrawalStatus = 'requested' | 'paid' | 'rejected';

export interface WithdrawalRequest {
  id: string;
  agentCode: string;
  points: number;
  status: WithdrawalStatus;
  requestedAt: string;
  settledAt?: string;
  /** Admin's reason when rejected. */
  note?: string;
}

export interface ReferralAgent {
  code: string;
  agentName: string;
  /** Only an approved agent can earn — mirrors AgentApplication.status. */
  isApproved: boolean;
  /** Admin removed them: they stop earning, and the balance freezes. */
  isRemoved: boolean;
  /** Admin blocked redemption: they keep earning but cannot withdraw. */
  isRedemptionBlocked: boolean;
}

export interface ReferralSettings {
  /** Admin-set minimum balance before a withdrawal can be requested. */
  withdrawalThresholdPoints: number;
  /** Global kill switch, independent of any per-agent block. */
  isRedemptionPausedGlobally: boolean;
}

/** Why an award was refused, so the UI can explain rather than fail silently. */
export type AwardRejection =
  | 'no_referral_code'
  | 'unknown_code'
  | 'agent_not_approved'
  | 'agent_removed'
  | 'self_referral'
  /**
   * This listing has already paid out. Not a business rule — it exists so a
   * double-clicked Approve, or a listing re-approved after an edit, cannot
   * mint a second ₹400.
   */
  | 'already_awarded';

export type AwardResult =
  { ok: true; entry: ReferralLedgerEntry } | { ok: false; reason: AwardRejection };

export type WithdrawalRejection =
  'unknown_code' | 'agent_removed' | 'redemption_blocked' | 'redemption_paused' | 'below_threshold';

export type WithdrawalResult =
  | { ok: true; request: WithdrawalRequest }
  | { ok: false; reason: WithdrawalRejection; balancePoints: number; thresholdPoints: number };
