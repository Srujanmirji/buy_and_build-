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
}

export type Redirect = '/' | '/auth' | '/onboarding';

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
}: GuardState): Redirect | null {
  // Redirecting during the restore throws every returning user back to
  // sign-in for the half-second before their session is known.
  if (isRestoring) return null;

  if (!isSignedIn) return ACCOUNT_ROUTES.includes(route) ? '/auth' : null;

  // Verifying a phone number created the account; the answers behind it are
  // what make the marketplace show anything relevant. An unfinished account
  // is sent back from everywhere, so closing the app changes nothing — the
  // check is on the account, not on anything the phone remembers.
  if (!isOnboarded) return route === 'onboarding' ? null : '/onboarding';

  // Finished, and still on a screen that only exists to get you here.
  return route === 'onboarding' || route === 'auth' ? '/' : null;
}
