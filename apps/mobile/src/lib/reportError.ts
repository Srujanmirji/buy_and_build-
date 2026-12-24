import { API_BASE_URL, APP_VERSION } from './config';
import { errorReport } from './errorReport';

/** One of each per opening of the app: a screen that crashes in a loop must not flood the log. */
const sent = new Set<string>();

/** Tells the server something broke. Fire and forget: a report must never cause a second failure. */
export function reportError(error: unknown, where: { path?: string; componentStack?: string } = {}): void {
  const report = errorReport(error, { ...where, platform: process.env.EXPO_OS ?? '', version: APP_VERSION });
  // A developer sees it in the terminal already.
  if (__DEV__ || sent.has(report.message)) return;
  sent.add(report.message);
  fetch(`${API_BASE_URL}/v1/client-errors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  }).catch((): null => null);
}
