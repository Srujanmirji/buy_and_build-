import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { registerPushDevice } from './notifications.client';
import { askPermission, createPushPrefs, createRegistrar, type Permission } from './push';

/**
 * expo-notifications, behind the plain functions in `push.ts`. Module-level
 * because sign-out (`lib/sessionContext.tsx`) needs the registered token from
 * outside React.
 */

const PLATFORM = process.env.EXPO_OS === 'ios' ? 'ios' : 'android';

/** Must match the server's `channelId` (N2), and its importance is fixed once created. */
const CHANNEL_ID = 'default';

/** Empty until push is set up (the client's EAS project, PHASE1_PLAN §4). */
const PROJECT_ID: string =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? '';

/**
 * Whether this build can receive push at all. Where it cannot, nothing asks
 * for permission and Account shows no switch. Expo Go on Android has had no
 * remote push since SDK 53, and its token listener throws there.
 *
 * No push at launch: a build turns it on with EXPO_PUBLIC_PUSH=true. A
 * project id alone is not enough, since `eas init` writes one.
 */
export const isPushAvailable =
  process.env.EXPO_PUBLIC_PUSH === 'true' &&
  PROJECT_ID !== '' &&
  !(PLATFORM === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient);

export const pushPrefs = createPushPrefs(SecureStore);
export const pushRegistrar = createRegistrar((token) => registerPushDevice(token, PLATFORM));

/**
 * Whether tapping a notification is what opened the app: it leads straight to
 * its page, so nothing is played first. A browser has no such answer.
 */
export function isOpenedByPush(): boolean {
  try {
    return (
      Notifications.getLastNotificationResponse()?.actionIdentifier ===
      Notifications.DEFAULT_ACTION_IDENTIFIER
    );
  } catch {
    return false;
  }
}

/**
 * While the app is open a new notification joins the inbox quietly: no banner
 * and no sound over what the person is doing (DESIGN.md, screen 20; HIG,
 * Notifications). It still lands in Notification Center.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** How long sign-out and switching off wait on the network before giving up. */
export const REMOVE_WAIT_MS = 5000;

/**
 * The token to remove from the server: what this run registered (waiting for
 * a request in flight), or else the phone's own, since an earlier run may
 * have registered it. None when push was never allowed: nothing to remove.
 */
export async function tokenToRemove(): Promise<string | null> {
  const released = await pushRegistrar.release();
  if (released !== null) return released;
  return (await readPermission()).granted ? pushToken() : null;
}

/** Safe to repeat: recreating a channel with the same values does nothing. */
export async function createChannel(): Promise<void> {
  if (PLATFORM !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Updates',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

function permissionFrom(response: Notifications.NotificationPermissionsStatus): Permission {
  return { granted: response.granted, canAskAgain: response.canAskAgain };
}

export async function readPermission(): Promise<Permission> {
  return permissionFrom(await Notifications.getPermissionsAsync());
}

/** Alerts and sound only: the app sets no badge, so it does not ask for one. */
export function requestPermission(): Promise<Permission> {
  // A build without push never raises the phone's prompt, whoever calls.
  if (!isPushAvailable) return readPermission();
  return askPermission({
    createChannel,
    request: async () =>
      permissionFrom(
        await Notifications.requestPermissionsAsync({
          ios: { allowAlert: true, allowSound: true, allowBadge: false },
        }),
      ),
  });
}

/**
 * This phone's Expo push token, or null when this build cannot have one: no
 * EAS project id yet (the client's setup, PHASE1_PLAN §4) or Expo Go on
 * Android. Throws when it could but the request failed (no signal, no
 * Firebase config): callers decide whether that matters. Registering shrugs
 * and tries again on the next start, sign-in or token change; switching off
 * must not claim it told the server.
 */
export async function pushToken(
  devicePushToken?: Notifications.DevicePushToken,
): Promise<string | null> {
  if (!isPushAvailable) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID, devicePushToken })).data;
}
