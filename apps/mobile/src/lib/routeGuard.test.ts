import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsAccount, redirectFor, returnPath } from './routeGuard.ts';

const state = (over: Partial<Parameters<typeof redirectFor>[0]> = {}) => ({
  isRestoring: false,
  isSignedIn: false,
  isOnboarded: false,
  route: '',
  // Cart, checkout and orders keep their own rules for when ordering is switched on.
  isOrdering: true,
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
  for (const route of [
    'onboarding',
    'checkout',
    'order',
    'orders',
    'sell',
    'notifications',
    'inbox',
    'requirements',
    'support',
    'my-messages',
    'change-number',
  ]) {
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
  for (const path of ['/sell/property', '/sell/listings', '/sell/leads', '/sell/service']) {
    assert.equal(
      redirectFor(state({ route: 'sell', path })),
      `/auth?next=${encodeURIComponent(path)}`,
      path,
    );
  }
});

test('the Orders tab stays put signed out, but an order and checkout ask', () => {
  assert.equal(redirectFor(state({ route: 'orders', path: '/orders' })), null);
  assert.equal(
    redirectFor(state({ route: 'orders', path: '/orders', isOrdering: false })),
    '/materials',
  );
  for (const [route, path] of [
    ['order', '/order/BNB-1'],
    ['checkout', '/checkout'],
  ] as const) {
    assert.equal(
      redirectFor(state({ route, path })),
      `/auth?next=${encodeURIComponent(path)}`,
      path,
    );
  }
});

test("the cart is this phone's own until it is ordered", () => {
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
    redirectFor(state({ route: 'order', path: '/order/BNB-1' })),
    '/auth?next=%2Forder%2FBNB-1',
  );
  assert.equal(
    redirectFor(
      state({
        isSignedIn: true,
        isOnboarded: true,
        route: 'auth',
        next: '/properties/PROP-2026-580608',
      }),
    ),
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
    redirectFor(
      state({
        isSignedIn: true,
        isOnboarded: true,
        route: 'onboarding',
        next: '/services/srv-102',
      }),
    ),
    '/services/srv-102',
  );
});

test('a return address keeps the section it names, for a new account too', () => {
  const next = '/(properties)/(account)/account';
  const carried = `/onboarding?next=${encodeURIComponent(next)}`;

  assert.equal(redirectFor(state({ isSignedIn: true, route: 'auth', next })), carried);
  for (const route of ['auth', 'onboarding']) {
    assert.equal(
      redirectFor(state({ isSignedIn: true, isOnboarded: true, route, next })),
      next,
      route,
    );
  }
});

test('a session that ends on the inbox comes back to it in the same section', () => {
  // '/inbox' alone is three screens, and from sign-in the router opens Materials' one.
  for (const section of ['(properties)', '(materials)', '(services)']) {
    const inbox = `/${section}/(account)/inbox`;
    const path = returnPath([section, '(account)', 'inbox'], '/inbox');

    assert.equal(
      redirectFor(state({ route: 'inbox', path })),
      `/auth?next=${encodeURIComponent(inbox)}`,
    );
    assert.equal(
      redirectFor(state({ isSignedIn: true, isOnboarded: true, route: 'auth', next: path })),
      inbox,
    );
  }
  for (const list of [
    'my-leads',
    'my-listings',
    'my-enquiries',
    'my-material-enquiries',
    'my-interests',
  ]) {
    const path = returnPath(['(services)', '(account)', list], `/${list}`);
    const auth = `/auth?next=${encodeURIComponent(`/(services)/(account)/${list}`)}`;
    assert.equal(redirectFor(state({ route: list, path })), auth, list);
    assert.equal(needsAccount(list), true, list);
  }
  // Everywhere else the address is one screen, with its real code rather than '[code]'.
  assert.equal(
    returnPath(['(materials)', '(orders)', 'order', '[code]'], '/order/BNB-1'),
    '/order/BNB-1',
  );
  assert.equal(returnPath(['checkout'], '/checkout'), '/checkout');
});

test('a return address that is not an in-app path is ignored', () => {
  // It arrives in the URL, so it is untrusted: never another host, and never
  // back into sign-in, which would loop.
  const done = { isSignedIn: true, isOnboarded: true, route: 'auth' };
  for (const next of [
    '//evil.example',
    'https://evil.example',
    'orders',
    '/auth',
    '/onboarding?x=1',
    '/\\evil',
  ]) {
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
  for (const name of [
    'sell/index',
    'sell/property',
    'sell/service',
    'notifications',
    'inbox',
    'requirements',
    'checkout',
  ]) {
    assert.equal(needsAccount(name), true, name);
  }
  // Account and Saved explain themselves; the rest is public.
  for (const name of [
    '(properties)',
    'index',
    'account',
    'saved',
    'properties/[code]',
    'auth',
    'materials',
  ]) {
    assert.equal(needsAccount(name), false, name);
  }
});

test('with ordering off, links to the cart, checkout and orders land on the Materials home', () => {
  for (const route of ['cart', 'checkout', 'order', 'orders']) {
    for (const isSignedIn of [false, true]) {
      const to = redirectFor(
        state({ route, isOrdering: false, isSignedIn, isOnboarded: isSignedIn }),
      );
      assert.equal(to, '/materials', `${route}, signed in: ${isSignedIn}`);
    }
  }
});

test('closed pages stay closed while the sign-in cannot be checked, but wait for the first read', () => {
  assert.equal(
    redirectFor(state({ route: 'cart', isOrdering: false, isUnchecked: true })),
    '/materials',
  );
  assert.equal(redirectFor(state({ route: 'cart', isOrdering: false, isRestoring: true })), null);
});

test('ordering is off unless the app was built with it on', () => {
  assert.equal(redirectFor(state({ route: 'checkout', isOrdering: undefined })), '/materials');
});

test('with ordering off, the rest of Materials stays open', () => {
  for (const route of ['materials', 'material', 'categories', 'material-search', 'shop', 'material-list']) {
    assert.equal(redirectFor(state({ route, isOrdering: false })), null, route);
  }
});

test('sign-in comes back to the leads of the listing that was asked for', () => {
  const code = 'PROP-2026-580608';
  assert.equal(
    returnPath(['(properties)', '(sell)', 'sell', 'leads'], '/sell/leads', code),
    `/sell/leads?listing=${code}`,
  );
  assert.equal(
    returnPath(['(services)', '(account)', 'my-leads'], '/my-leads', code),
    `/(services)/(account)/my-leads?listing=${code}`,
  );
  // Only the leads pages carry it, and only a listing code: anybody can type a link.
  assert.equal(returnPath(['sell', 'listings'], '/sell/listings', code), '/sell/listings');
  for (const typed of ['x&next=/evil', '', ['a'], undefined]) {
    assert.equal(returnPath(['sell', 'leads'], '/sell/leads', typed), '/sell/leads');
  }
});
