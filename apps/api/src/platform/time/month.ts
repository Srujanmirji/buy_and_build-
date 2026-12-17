/** India has one time zone and no daylight saving: always UTC+05:30. */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * The first moment of the current calendar month in India, as a UTC instant.
 *
 * A calendar month, not a rolling thirty days: with a rolling window someone
 * who spent their five reveals on the 31st could spend five more on the 1st
 * and still be inside "the last 30 days". The ledger counts the same way, so
 * "this month" means the same thing on both screens.
 *
 * In India's month, not UTC's: the people using it are in India, and a UTC
 * month would turn over at 05:30 on the 1st.
 */
export function startOfMonth(now: Date): Date {
  const india = new Date(now.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), 1) - IST_OFFSET_MS);
}

/** The first moment of the next calendar month in India: when a monthly allowance comes back. */
export function startOfNextMonth(now: Date): Date {
  const india = new Date(now.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth() + 1, 1) - IST_OFFSET_MS);
}
