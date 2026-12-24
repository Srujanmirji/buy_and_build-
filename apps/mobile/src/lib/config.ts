import Constants from 'expo-constants';
import { releaseConfigProblem } from './configCheck';

/**
 * Where the API lives.
 *
 * On a physical device `localhost` is the phone, not the machine running the
 * backend — a device on the same wifi has to be given the laptop's LAN
 * address. Set it in app.json's `extra.apiBaseUrl`, or override it per-run
 * with EXPO_PUBLIC_API_BASE_URL.
 *
 * Nothing secret belongs here. Anything reachable from the app is readable by
 * anyone who unpacks it.
 */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  'http://localhost:4000';

/**
 * Where the catalogue's images are served from.
 *
 * The catalogue stores them as site-relative paths, which resolve on the
 * website and nowhere else — see lib/images.ts. This is the website's origin,
 * not the API's, and it is deliberately empty by default: an unset value
 * shows no image, where a guessed one shows a broken image on every card.
 */
export const ASSET_BASE_URL =
  process.env.EXPO_PUBLIC_ASSET_BASE_URL ??
  (Constants.expoConfig?.extra?.assetBaseUrl as string | undefined) ??
  '';

/** This version of the app, sent with every request so the API can ask an old one to update. */
export const APP_VERSION = Constants.expoConfig?.version ?? '';

/** The app's number in App Store Connect, for the "Please update" button. Empty until Apple has given one. */
export const IOS_APP_STORE_ID =
  process.env.EXPO_PUBLIC_IOS_APP_STORE_ID ??
  (Constants.expoConfig?.extra?.iosAppStoreId as string | undefined) ??
  '';

const problem = releaseConfigProblem({
  isDev: __DEV__,
  apiBaseUrl: API_BASE_URL,
  assetBaseUrl: ASSET_BASE_URL,
});
if (problem !== null) throw new Error(problem);
