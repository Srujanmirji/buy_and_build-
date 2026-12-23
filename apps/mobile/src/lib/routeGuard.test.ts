import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsAccount, redirectFor, returnPath } from './routeGuard.ts';

const state = (over: Partial<Parameters<typeof redirectFor>[0]> = {}) => ({
  isRestoring: false,
  isSignedIn: false,
  isOnboarded: false,
  route: '',
  ...over,
});

test('nobody is moved while the session is still being read', () => {
  assert.equal(redirectFor(state({ isRestoring: true, isSignedIn: true })), null);
});

test('browsing signed out is allowed', () => {
  assert.equal(redirectFor(state({ route: '' })), null);
  assert.equal(redirectFor(state({ route: 'auth' })), null);
});

test('the screens that need an account send you to sign in', () => {
  for (const route of ['onboarding', 'checkout', 'order', 'orders', 'sell', 'notifications', 'inbox', 'requirements']) {
    assert.equal(redirectFor(state({ route })), '/auth', route);
  }
});

test('the Account tab stays put signed out and offers sign-in itself', () => {
  // A tab that turned into a sign-in modal would trap someone who only wanted
  // the privacy policy, and Close would have nowhere to go back to.
  assert.equal(redirectFor(state({ route: 'account' })), null);
});

test('the Sell tab stays put signed out too, but the screens behind it ask', () => {
  // Its own screen says what selling needs; Close on sign-in used to land on Home.
  assert.equal(redirectFor(state({ route: 'sell', path: '/sell' })), null);
  for (const path of ['/sell/property', '/sell/listings', '/sell/leads', '/sell/service', '/sell/posted']) {
    assert.equal(redirectFor(state({ route: 'sell', path })), `/auth?next=${encodeURIComponent(path)}`, path);
  }
});

test('the cart is this phone\'s own until it is ordered', () => {
  assert.equal(redirectFor(state({ route: 'cart' })), null);
  assert.equal(redirectFor(state({ route: 'material' })), null);
});

test('a new account sees the details screen once, straight after signing in', () => {
  const unfinished = { isSignedIn: true, isOnboarded: false };

  assert.equal(redirectFor(state({ ...unfinished, route: 'auth' })), '/onboarding');
  // Skippable, so not forced anywhere else.
  assert.equal(redirectFor(state({ ...unfinished, route: '' })), null);
  assert.equal(redirectFor(state({ ...unfinished, route: 'materials' })), null);
  assert.equal(redirectFor(state({ ...unfinished, route: 'properties' })), null);
});

test('the wizard itself stays reachable, or the redirect chases its own tail', () => {
  assert.equal(
    redirectFor(state({ isSignedIn: true, isOnboarded: false, route: 'onboarding' })),
    null,
  );
});

test('a finished account leaves the screens that only led here', () => {
  const done = { isSignedIn: true, isOnboarded: true };

  assert.equal(redirectFor(state({ ...done, route: 'onboarding' })), '/');
  assert.equal(redirectFor(state({ ...done, route: 'auth' })), '/');
  assert.equal(redirectFor(state({ ...done, route: 'materials' })), null);
});

test('signing in carries you back to where you were', () => {
  // The failure this guards: tapping "Sign in" on a property to reveal its
  // owner's number, and landing on the materials shelf afterwards.
  assert.equal(
    redirectFor(state({ route: 'orders', path: '/orders' })),
    '/auth?next=%2Forders',
  );
  assert.equal(
    redirectFor(state({ isSignedIn: true, isOnboarded: true, route: 'auth', next: '/properties/PROP-2026-580608' })),
    '/properties/PROP-2026-580608',
  );
});

test('a new account keeps the return address through onboarding', () => {
  const unfinished = { isSignedIn: true, isOnboarded: false };

  assert.equal(
    redirectFor(state({ ...unfinished, route: 'auth', next: '/services/srv-102' })),
    '/onboarding?next=%2Fservices%2Fsrv-102',
  );
  assert.equal(
    redirectFor(state({ isSignedIn: true, isOnboarded: true, route: 'onboarding', next: '/services/srv-102' })),
    '/services/srv-102',
  );
});

test('a return address keeps the section it names, for a new account too', () => {
  const next = '/(properties)/(account)/account';
  const carried = `/onboarding?next=${encodeURIComponent(next)}`;

  assert.equal(redirectFor(state({ isSignedIn: true, route: 'auth', next })), carried);
  for (const route of ['auth', 'onboarding']) {
    assert.equal(redirectFor(state({ isSignedIn: true, isOnboarded: true, route, next })), next, route);
  }
});

test('a session that ends on the inbox comes back to it in the same section', () => {
  // '/inbox' alone is three screens, and from sign-in the router opens Materials' one.
  for (const section of ['(properties)', '(materials)', '(services)']) {
    const inbox = `/${section}/(account)/inbox`;
    const path = returnPath([section, '(account)', 'inbox'], '/inbox');

    assert.equal(redirectFor(state({ route: 'inbox', path })), `/auth?next=${encodeURIComponent(inbox)}`);
    assert.equal(redirectFor(state({ isSignedIn: true, isOnboarded: true, route: 'auth', next: path })), inbox);
  }
  // Everywhere else the address is one screen, with its real code rather than '[code]'.
  assert.equal(returnPath(['(materials)', '(orders)', 'order', '[code]'], '/order/BNB-1'), '/order/BNB-1');
  assert.equal(returnPath(['checkout'], '/checkout'), '/checkout');
});

test('a return address that is not an in-app path is ignored', () => {
  // It arrives in the URL, so it is untrusted: never another host, and never
  // back into sign-in, which would loop.
  const done = { isSignedIn: true, isOnboarded: true, route: 'auth' };
  for (const next of ['//evil.example', 'https://evil.example', 'orders', '/auth', '/onboarding?x=1', '/\\evil']) {
    assert.equal(redirectFor(state({ ...done, next })), '/', next);
  }
});

test('no return address still means home', () => {
  assert.equal(redirectFor(state({ isSignedIn: true, isOnboarded: true, route: 'auth' })), '/');
});

test('a session that could not be checked sends nobody to sign in', () => {
  for (const route of ['sell', 'notifications', 'requirements', 'auth', '']) {
    assert.equal(redirectFor(state({ isUnchecked: true, route })), null, route);
  }
});

test('screens that need an account are known by their route name in any stack', () => {
  for (const name of ['sell/index', 'sell/property', 'sell/service', 'notifications', 'inbox', 'requirements', 'checkout']) {
    assert.equal(needsAccount(name), true, name);
  }
  // Account and Saved explain themselves; the rest is public.
  for (const name of ['(properties)', 'index', 'account', 'saved', 'properties/[code]', 'auth', 'materials']) {
    assert.equal(needsAccount(name), false, name);
  }
});
