import * as SecureStore from 'expo-secure-store';

/**
 * The session token, and the only place it is kept.
 *
 * The website never sees its own token — it gets an HttpOnly cookie, so a
 * script that gains a foothold cannot read the session and use it elsewhere.
 * An app has no such protection to fall back on, which makes *where* it is
 * stored the whole defence.
 *
 * expo-secure-store is the iOS Keychain and the Android Keystore. Not
 * AsyncStorage, which is plain files on disk and readable on a rooted or
 * jailbroken device. Not a persisted state store, for the same reason.
 */
const SESSION_KEY = 'buybuild.session.token';

export async function readSessionToken(): Promise<string | null> {
  return SecureStore.getItemAsync(SESSION_KEY);
}

export async function saveSessionToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, token);
}

/**
 * Told when the token is thrown away.
 *
 * `clearSessionToken` is called from inside `apiRequest` when the server
 * answers 401, which happens far from React. Without a way back, the Keychain
 * empties while the app still shows a signed-in user — every screen looks
 * fine and every request fails, which is the confusing half of the bug.
 *
 * One listener, because there is one: the session provider. A Set if that
 * ever stops being true.
 */
let notifyCleared: (() => void) | null = null;

export function onSessionCleared(listener: (() => void) | null): void {
  notifyCleared = listener;
}

export async function clearSessionToken(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
  notifyCleared?.();
}
