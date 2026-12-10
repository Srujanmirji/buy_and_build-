import { randomInt } from 'node:crypto';

/** Enough that a clash on every try means something is wrong, not unlucky. */
const ATTEMPTS = 5;

/**
 * A public reference such as `BNB-2026-482913`: the prefix, the year and six
 * random digits. Random rather than sequential so codes do not reveal volume.
 * ponytail: 900,000 codes per prefix per year; widen the digits (a format
 * change for URLs and tests) if a prefix ever nears that.
 */
export function yearCode(prefix: string, now = new Date()): string {
  return `${prefix}-${now.getFullYear()}-${randomInt(100_000, 1_000_000)}`;
}

/**
 * Runs `insert` with fresh codes until it returns a row.
 *
 * `insert` must write with `.onConflictDoNothing({ target: <code column> })`
 * and return `undefined` when that skips the row. A conflict that names the
 * code column only resolves a taken code; every other constraint still throws.
 * That matters inside a transaction, where a caught unique-violation error
 * would leave the transaction aborted.
 */
export async function withFreshCode<T>(
  prefix: string,
  insert: (code: string) => Promise<T | undefined>,
): Promise<T> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const row = await insert(yearCode(prefix));
    if (row !== undefined) return row;
  }
  throw new Error(`No free ${prefix} code after ${ATTEMPTS} tries`);
}
