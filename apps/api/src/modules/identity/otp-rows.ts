import { createHash } from 'node:crypto';

/** How many requests in one window, and in one day. */
export interface OtpRequestLimits {
  perWindow: number;
  windowMinutes: number;
  perDay: number;
}

export interface OtpTextTotals {
  perHour: number;
  perDay: number;
}

/** The limits on texts that are paid for, whatever number they go to. */
export interface OtpPaidTextLimits {
  total: OtpTextTotals;
  /** What one network address may cause. */
  perAddress: OtpTextTotals;
}

export interface OtpWrongCodeLimits {
  perVisitor: number;
  perNumber: number;
  lockMinutes: number;
}

/**
 * What a row in `otp_challenges` records, held in `attempts`. MSG91 makes and
 * checks the codes, so no row holds one: `code_hash` says which visitor.
 */
export const ROW = {
  /** The website asked whether it may send a code. */
  ask: 0,
  /** This server sent a text. Counts against the total, and is paid for. */
  text: 1,
  /** A visitor's wrong code. */
  wrongCode: 2,
  /** A visitor's lock on a number, live until `expires_at`. */
  lock: 3,
  /**
   * The same text once more, against the address that asked and with no number.
   * Its own row because a text's number and visitor are cleared at sign-in.
   */
  addressText: 4,
} as const;

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/**
 * When there is room for one more, given what was counted, newest first: the
 * Nth newest leaving its window is what makes room. In the past means now.
 */
export function roomAt(
  newestFirst: ReadonlyArray<{ at: Date }>,
  { perHour, perDay }: OtpTextTotals,
  hourMs = HOUR_MS,
): number {
  return Math.max(
    (newestFirst[perHour - 1]?.at.getTime() ?? 0) + hourMs,
    (newestFirst[perDay - 1]?.at.getTime() ?? 0) + DAY_MS,
  );
}

export function visitorHash(phone: string, visitor: string): Buffer {
  return createHash('sha256').update(`${phone}|${visitor}`).digest();
}
