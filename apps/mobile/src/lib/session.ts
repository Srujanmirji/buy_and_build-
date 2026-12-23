import * as SecureStore from 'expo-secure-store';
import { createTokenStore } from './tokenStore';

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
const store = createTokenStore(SecureStore, 'buybuild.session.token');

export const readSessionToken = store.read;
export const saveSessionToken = store.save;

/**
 * Told when the token is thrown away.
 *
 * `clearSessionToken` is called from inside `apiRequest` when the server
 * answers 401, which happens far from React. Without a way back, the Keychain
 * empties while the app still shows a signed-in user — every screen looks
 * fine and every request fails, which is the confusing half of the bug.
 */
export const onSessionCleared = store.onCleared;
export const clearSessionToken = store.clear;
export const clearRefusedToken = store.clearRefused;
