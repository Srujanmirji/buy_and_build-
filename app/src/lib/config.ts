import Constants from 'expo-constants';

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
