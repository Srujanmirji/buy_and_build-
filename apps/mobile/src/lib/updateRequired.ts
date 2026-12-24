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

/**
 * The button on the "Please update" page, or null where there is no page to
 * open: an iPhone build made before App Store Connect gave the app its number.
 * Then the page says what to do in words rather than link somewhere guessed.
 */
export function storeLink(os: string | undefined, iosAppId: string, playUrl: string): { label: string; url: string } | null {
  if (os === 'android') return { label: 'Open the Play Store', url: playUrl };
  if (os === 'ios' && /^\d+$/.test(iosAppId)) {
    return { label: 'Open the App Store', url: `https://apps.apple.com/app/id${iosAppId}` };
  }
  return null;
}

export const isUpdateRequired = (): boolean => isRequired;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
