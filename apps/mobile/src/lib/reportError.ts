import { API_BASE_URL, APP_VERSION } from './config';
import { errorReport } from './errorReport';
import { catchGlobalErrors, type ErrorSources } from './globalErrors';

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

/** Called once, as the app starts. In development React Native shows these errors itself. */
export function reportGlobalErrors(): void {
  if (__DEV__) return;
  const { ErrorUtils: errorUtils, HermesInternal: hermes } = globalThis as unknown as {
    ErrorUtils: ErrorSources['errorUtils'];
    HermesInternal?: ErrorSources['hermes'];
  };
  catchGlobalErrors({ report: reportError, errorUtils, hermes });
}
