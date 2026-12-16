/** http(s)://localhost or 127.0.0.1, with or without a port or path. By hand: React Native's `URL` has no reliable `hostname`. */
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i;

function isUnusable(url: string): boolean {
  return url.trim() === '' || LOCAL.test(url.trim());
}

/**
 * Why this build must not run, or null. On someone else's phone `localhost`
 * is that phone, so a release build made without the addresses is a dead app,
 * and without the website's address its Privacy link opens nothing.
 */
export function releaseConfigProblem({
  isDev,
  apiBaseUrl,
  assetBaseUrl,
}: {
  isDev: boolean;
  apiBaseUrl: string;
  assetBaseUrl: string;
}): string | null {
  if (isDev) return null;
  if (isUnusable(apiBaseUrl)) {
    return `This release build has no server address (got "${apiBaseUrl}"). Set EXPO_PUBLIC_API_BASE_URL to the live API and build again.`;
  }
  if (isUnusable(assetBaseUrl)) {
    return `This release build has no website address (got "${assetBaseUrl}"). Set EXPO_PUBLIC_ASSET_BASE_URL to the live website and build again.`;
  }
  return null;
}
