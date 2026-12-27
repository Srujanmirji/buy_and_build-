import { MATERIALS_ORDERING } from '../features/marketplace/materialsOrdering.ts';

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
  /** There is a saved sign-in, but the server could not be asked about it. */
  isUnchecked?: boolean;
  isSignedIn: boolean;
  isOnboarded: boolean;
  /** The first path segment. '' is the home route. */
  route: string;
  /** The whole path — '/properties/PROP-1' — so sign-in can bring you back to it. */
  path?: string;
  /** Where to land once signed in, from `?next=` on the current URL. Untrusted; see `safeNext`. */
  next?: string;
  /** Whether materials can be ordered. Only tests pass it; the app's own build setting is the default. */
  isOrdering?: boolean;
}

/** The cart and what follows it: closed, even to a typed link, while materials take enquiries. */
const ORDERING_ROUTES = ['cart', 'checkout', 'order', 'orders'];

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

/**
 * The address sign-in comes back to. The Account stack is in all three
 * sections, so its screens keep their section; without it the router opens
 * Materials' one. The leads pages keep the listing they were opened for.
 */
export function returnPath(
  segments: readonly string[],
  pathname: string,
  listing?: unknown,
): string {
  const path = segments[1] === '(account)' ? `/${segments.join('/')}` : pathname;
  const isLeads = path === '/sell/leads' || path.endsWith('/my-leads');
  return isLeads && typeof listing === 'string' && /^PROP-\d{4}-\d+$/.test(listing)
    ? `${path}?listing=${listing}`
    : path;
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
 *
 * Not Account: it is a tab, and signed out it shows its own Sign in button and
 * the legal links (screen 13, App Review 5.1.1(i) and (v)).
 */
const ACCOUNT_ROUTES = [
  'onboarding',
  'checkout',
  'order',
  'orders',
  'sell',
  'notifications',
  'inbox',
  'my-leads',
  'my-listings',
  'my-enquiries',
  'my-material-enquiries',
  'my-interests',
  'requirements',
  'support',
  'my-messages',
  'change-number',
];

/** Whether a screen, by its name in any stack ('sell/property'), means nothing without an account. */
export function needsAccount(routeName: string): boolean {
  return ACCOUNT_ROUTES.includes(routeName.split('/')[0] ?? '');
}

/** The Sell and Orders tabs, unlike the screens behind them, have their own signed-out screens, as Account does. */
const GUEST_TABS = ['/sell', '/orders'];

export function redirectFor({
  isRestoring,
  isUnchecked = false,
  isSignedIn,
  isOnboarded,
  route,
  path,
  next,
  isOrdering = MATERIALS_ORDERING,
}: GuardState): Redirect | null {
  // Redirecting during the restore throws every returning user back to
  // sign-in for the half-second before their session is known.
  if (isRestoring) return null;
  // Before anything about who they are: nobody is asked to sign in for a closed page.
  if (!isOrdering && ORDERING_ROUTES.includes(route)) return '/materials';
  // Nor does a check that could not be made send anyone to sign in: theirs may still be good.
  if (isUnchecked) return null;

  // Signed out on a screen that needs an account: sign in, and come back.
  if (!isSignedIn) {
    return ACCOUNT_ROUTES.includes(route) && !GUEST_TABS.includes(path ?? '')
      ? withNext('/auth', safeNext(path))
      : null;
  }

  const destination = safeNext(next);

  // A new account is shown the details screen once, straight after signing
  // in, carrying the return address through. It can be skipped, so it is not
  // forced on any other screen: someone who came to see one phone number gets
  // it, and the account screen asks again later.
  if (!isOnboarded) return route === 'auth' ? withNext('/onboarding', destination) : null;

  // Finished, and still on a screen that only existed to get you here. This
  // is the one place that decides where sign-in leads; the sign-in screen
  // used to redirect as well, and whichever ran last won.
  return route === 'onboarding' || route === 'auth' ? (destination ?? '/') : null;
}
