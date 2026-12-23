/**
 * Whether the API has refused this version of the app (426
 * APP_UPDATE_REQUIRED). Noted by the API client, far from React, and read by
 * the root layout, which then shows the one "Please update" page. It never
 * goes back: only installing a newer version changes the answer.
 */
let isRequired = false;
const listeners = new Set<() => void>();

export function noteFailure(failure: { status: number; code?: string }): void {
  if (isRequired || failure.status !== 426 || failure.code !== 'APP_UPDATE_REQUIRED') return;
  isRequired = true;
  listeners.forEach((tell) => tell());
}

export const isUpdateRequired = (): boolean => isRequired;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
