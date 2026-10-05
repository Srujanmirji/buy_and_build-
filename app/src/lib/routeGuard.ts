/**
 * Where a person is allowed to be, given who they are.
 *
 * Kept apart from React on purpose: this is the only branchy thing in the
 * navigation, and as a plain function it can be checked without a renderer,
 * a device or a running server. The screen that uses it is four lines.
 */
export interface GuardState {
  /** The token is still being read from the Keychain. Nobody knows anything yet. */
  isRestoring: boolean;
  isSignedIn: boolean;
  isOnboarded: boolean;
  /** The first path segment. '' is the home route. */
  route: string;
  /** The whole path — '/properties/PROP-1' — so sign-in can bring you back to it. */
  path?: string;
  /** Where to land once signed in, from `?next=` on the current URL. Untrusted; see `safeNext`. */
  next?: string;
}

/** A path inside the app: '/', '/auth?next=…', or wherever `next` pointed. */
export type Redirect = string;

/**
 * A return address, if it is safe to follow.
 *
 * It comes from the URL, so it is treated like anything else from outside:
 * only a path inside the app, never another host ("//evil.example"), and never
 * sign-in or onboarding, which would send a finished account round in a loop.
 */
export function safeNext(value: string | undefined): string | null {
  if (value === undefined || !value.startsWith('/')) return null;
  if (value.startsWith('//') || value.includes('\\')) return null;
  if (/^\/(auth|onboarding)(?:[/?#]|$)/.test(value)) return null;
  return value;
}

function withNext(base: '/auth' | '/onboarding', next: string | null): Redirect {
  return next === null ? base : `${base}?next=${encodeURIComponent(next)}`;
}

/**
 * The routes that mean nothing without an account.
 *
 * Browsing is public — the catalogue, properties and services all read
 * without one, and the cart is this phone's own until it is ordered. These
 * all speak to endpoints that answer 401, so sending someone to sign in
 * is kinder than letting the screen fail.
 */
const ACCOUNT_ROUTES = ['onboarding', 'checkout', 'order', 'orders', 'account', 'sell'];

export function redirectFor({
  isRestoring,
  isSignedIn,
  isOnboarded,
  route,
  path,
  next,
}: GuardState): Redirect | null {
  // Redirecting during the restore throws every returning user back to
  // sign-in for the half-second before their session is known.
  if (isRestoring) return null;

  // Signed out on a screen that needs an account: sign in, and come back.
  if (!isSignedIn) return ACCOUNT_ROUTES.includes(route) ? withNext('/auth', safeNext(path)) : null;

  const destination = safeNext(next);

  // Verifying a phone number created the account; the answers behind it are
  // what make the marketplace show anything relevant. An unfinished account
  // is sent back from everywhere — carrying the return address through, so a
  // new account lands where it was headed once onboarding is done.
  if (!isOnboarded) return route === 'onboarding' ? null : withNext('/onboarding', destination);

  // Finished, and still on a screen that only existed to get you here. This
  // is the one place that decides where sign-in leads; the sign-in screen
  // used to redirect as well, and whichever ran last won.
  return route === 'onboarding' || route === 'auth' ? destination ?? '/' : null;
}
