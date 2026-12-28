import { createTokenStore, type SecureBackend } from '../../lib/tokenStore.ts';
import { pushDestination, type Destination } from './inbox.ts';

/**
 * When the app asks for push, when it registers the phone, and the order of
 * sign-out. Plain functions, so they are tested without a phone;
 * `PushProvider.tsx` connects them to expo-notifications.
 */

/** What the phone says, from expo-notifications' permission response. */
export interface Permission {
  granted: boolean;
  /** False once the phone will not show its prompt again (denied on iOS, "don't ask again" on Android). */
  canAskAgain: boolean;
}

/** What this phone remembers about push for this app. */
export interface PushPrefs {
  /** The card has been shown, whatever the answer. It is not shown twice. */
  hasAsked: boolean;
  /** Switched off in Account. Nothing registers until it is switched back on. */
  isOff: boolean;
}

/**
 * The card after a first order, saved search or listing. Once only, never after the
 * phone has refused, and not when push is already allowed (Android 12 and
 * earlier allow it without asking).
 */
export function shouldOffer(prefs: PushPrefs, permission: Permission, isAvailable = true): boolean {
  return isAvailable && !prefs.hasAsked && !prefs.isOff && !permission.granted && permission.canAskAgain;
}

export function shouldRegister(state: {
  isSignedIn: boolean;
  prefs: PushPrefs;
  permission: Permission;
}): boolean {
  return state.isSignedIn && !state.prefs.isOff && state.permission.granted;
}

/**
 * The Account switch turned on: the person asked, so the system prompt comes
 * straight away if the phone can still show it. If it cannot, only Settings
 * can change it.
 */
export function enableStep(permission: Permission): 'register' | 'ask' | 'settings' {
  if (permission.granted) return 'register';
  return permission.canAskAgain ? 'ask' : 'settings';
}

/**
 * Android 13 shows no prompt until a channel exists, and Expo needs one before
 * a token, so the channel always comes first.
 */
export async function askPermission(steps: {
  createChannel: () => Promise<void>;
  request: () => Promise<Permission>;
}): Promise<Permission> {
  await steps.createChannel();
  return steps.request();
}

/**
 * Kept in the Keychain beside the session token, through the same store: two
 * small values do not justify a second storage library.
 */
export function createPushPrefs(backend: SecureBackend) {
  const asked = createTokenStore(backend, 'buybuild.push.asked');
  const off = createTokenStore(backend, 'buybuild.push.off');

  return {
    async read(): Promise<PushPrefs> {
      const [hasAsked, isOff] = await Promise.all([asked.read(), off.read()]);
      return { hasAsked: hasAsked !== null, isOff: isOff !== null };
    },
    markAsked: () => asked.save('yes'),
    setOff: (isOff: boolean) => (isOff ? off.save('off') : off.clear()),
  };
}

/** Root screens that lie over the tabs, by first segment. In a tab that segment is a group: '(services)'. */
const OVER_THE_TABS: ReadonlySet<string> = new Set(['properties', 'material', 'shop', 'services', 'premium', 'photos']);
/** The push destinations inside the Properties tabs. The others are screens of the root stack. */
const IN_PROPERTIES_TABS = /^\/(notifications|saved(\?show=searches)?|sell(\/(listings|leads|enquiries|business))?|\(properties\)\/.+)$/;

/**
 * How a tapped push opens its screen. From a page over the tabs, `push` to a
 * tab would put a second set of tabs on top, so that closes the page instead.
 * An open form or checkout is never closed.
 */
export function tapMethod(segments: readonly string[], path: string): 'push' | 'dismissTo' {
  return OVER_THE_TABS.has(segments[0] ?? '') && IN_PROPERTIES_TABS.test(path) ? 'dismissTo' : 'push';
}

/**
 * Routes each tapped push once. The last response is still there after a
 * re-render, and a launch tap must not open its screen again every time.
 * `segments`: the route the person is on.
 */
export function createTapRouter(go: (destination: Destination, segments: readonly string[]) => void) {
  const routed = new Set<string>();
  return (response: { id: string; data: unknown }, segments: readonly string[] = []) => {
    if (routed.has(response.id)) return;
    routed.add(response.id);
    go(pushDestination(response.data), segments);
  };
}

/**
 * Sends the token when it or the person changes, not on every render. A
 * failed request is not remembered, so the next chance tries again.
 *
 * Fetching the token and sending it run as one step, one at a time.
 * `release` (switching off, signing out) stops new steps, waits for the one
 * in flight, and returns what reached the server, so it can be removed: a
 * token that arrives after the person said stop is never sent. `start`
 * allows registering again.
 */
export function createRegistrar(put: (token: string) => Promise<void>) {
  let registered: { userId: string; token: string } | null = null;
  let queue: Promise<void> = Promise.resolve();
  let isStopped = false;

  return {
    start: () => {
      isStopped = false;
    },
    register(userId: string, getToken: () => Promise<string | null>): Promise<void> {
      const run = queue.then(async () => {
        if (isStopped) return;
        const token = await getToken();
        if (token === null || isStopped) return;
        if (registered?.userId === userId && registered.token === token) return;
        await put(token);
        registered = { userId, token };
      });
      queue = run.catch(() => undefined);
      return run;
    },
    async release(): Promise<string | null> {
      isStopped = true;
      await queue;
      const token = registered?.token ?? null;
      registered = null;
      return token;
    },
  };
}

/** Rejects if `step` has not settled in `ms`: a stalled network must not hold up sign-out. */
export function within<T>(step: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out')), ms);
  });
  return Promise.race([step, deadline]).finally(() => clearTimeout(timer));
}

/**
 * The phone is removed while the session can still prove whose it is, then the
 * session is revoked. Both are best-effort: a phone with no signal must still
 * be able to sign out.
 */
export async function signOutInOrder(steps: {
  token: string | null;
  removeDevice: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  clear: () => Promise<void>;
}): Promise<void> {
  if (steps.token !== null) await steps.removeDevice(steps.token).catch(() => undefined);
  await steps.logout().catch(() => undefined);
  await steps.clear();
}
