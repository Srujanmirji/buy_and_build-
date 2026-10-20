/**
 * The first moment of the current calendar month, in UTC.
 *
 * A calendar month, not a rolling thirty days: with a rolling window someone
 * who spent their five reveals on the 31st could spend five more on the 1st
 * and still be inside "the last 30 days". The ledger counts the same way, so
 * "this month" means the same thing on both screens.
 */
export function startOfMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
