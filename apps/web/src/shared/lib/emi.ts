import { todayInIndia } from '@buybuild/utils/listing-form/post-inputs';

// The arithmetic is shared with the app.
export {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  estimateEmi,
  loanToValue,
  type EmiEstimate,
} from '@buybuild/utils/loan';

// Shared with the app's posting wizard, whose "Available immediately" must mean the same day.
export { todayInIndia };

/** "Now", "From 5 Nov", or null when the poster did not say. */
export function availabilityLabel(availableFrom: string | null | undefined, now = new Date()): string | null {
  if (!availableFrom) return null;
  if (availableFrom <= todayInIndia(now)) return 'Now';

  const date = new Date(`${availableFrom}T00:00:00+05:30`);
  return `From ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(date)}`;
}
