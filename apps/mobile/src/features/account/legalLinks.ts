import { Alert, Linking } from 'react-native';
import { ASSET_BASE_URL } from '@/lib/config';

/** Said on every row and link that leaves the app for the website. */
export const OPENS_IN_BROWSER = process.env.EXPO_OS === 'ios' ? 'Opens in Safari' : 'Opens in your browser';

/**
 * Opens a page of the website in the phone's browser: the terms and the privacy
 * policy have one copy of the words, there (App Review 5.1.1(i) wants them in reach
 * inside the app: sign-in and About link them). `ASSET_BASE_URL` is the website's
 * origin (lib/config.ts); a build without it says so rather than opening
 * nothing, since a dead Privacy link is a review rejection.
 */
export function openSitePage(path: string): void {
  const base = ASSET_BASE_URL.replace(/\/+$/, '');
  if (base === '') {
    Alert.alert('Not available in this build', 'The website address is not set (EXPO_PUBLIC_ASSET_BASE_URL).');
    return;
  }
  void Linking.openURL(`${base}${path}`);
}
