import { Alert, Linking } from 'react-native';
import { ASSET_BASE_URL } from '@/lib/config';

/**
 * The legal pages, on the website: one copy of the words, kept by the people
 * who write them. App Review 5.1.1(i) wants the privacy policy reachable inside
 * the app; it is linked from sign-in and from Account › Legal.
 */
export const LEGAL_PAGES = [
  { label: 'Privacy policy', path: '/privacy' },
  { label: 'Terms of use', path: '/terms' },
] as const;

/** Said on every row and link that leaves the app for the website. */
export const OPENS_IN_BROWSER = process.env.EXPO_OS === 'ios' ? 'Opens in Safari' : 'Opens in your browser';

/**
 * Opens a page of the website in the phone's browser. `ASSET_BASE_URL` is the website's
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
