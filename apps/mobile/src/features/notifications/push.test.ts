import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SecureBackend } from '../../lib/tokenStore.ts';
import {
  askPermission,
  createPushPrefs,
  createRegistrar,
  createTapRouter,
  enableStep,
  shouldOffer,
  shouldRegister,
  signOutInOrder,
  tapMethod,
  within,
  type Permission,
} from './push.ts';

const ASKABLE: Permission = { granted: false, canAskAgain: true };
const GRANTED: Permission = { granted: true, canAskAgain: true };
const REFUSED: Permission = { granted: false, canAskAgain: false };
const FRESH = { hasAsked: false, isOff: false };

/** Lets a queued request reach the server stand-in. */
const started = () => new Promise((resolve) => setImmediate(resolve));

function memoryBackend(): SecureBackend {
  const items = new Map<string, string>();
  return {
    getItemAsync: async (key) => items.get(key) ?? null,
    setItemAsync: async (key, value) => void items.set(key, value),
    deleteItemAsync: async (key) => void items.delete(key),
  };
}

test('the card is offered once, to someone the phone can still ask', () => {
  assert.equal(shouldOffer(FRESH, ASKABLE), true);
});

test('the card is not offered again once asked, whatever the answer was', () => {
  assert.equal(shouldOffer({ hasAsked: true, isOff: false }, ASKABLE), false);
});

test('the card is not offered when the phone says it cannot ask, or already allows it', () => {
  assert.equal(shouldOffer(FRESH, REFUSED), false);
  assert.equal(shouldOffer(FRESH, GRANTED), false);
});

test('the card is not offered to someone who switched push off in Account', () => {
  assert.equal(shouldOffer({ hasAsked: false, isOff: true }, ASKABLE), false);
});

test('a phone registers only when signed in, allowed, and not switched off', () => {
  assert.equal(shouldRegister({ isSignedIn: true, prefs: FRESH, permission: GRANTED }), true);
  assert.equal(shouldRegister({ isSignedIn: false, prefs: FRESH, permission: GRANTED }), false);
  assert.equal(shouldRegister({ isSignedIn: true, prefs: FRESH, permission: ASKABLE }), false);
  assert.equal(
    shouldRegister({
      isSignedIn: true,
      prefs: { hasAsked: true, isOff: true },
      permission: GRANTED,
    }),
    false,
  );
});

test('switching push on registers, asks, or sends to Settings, by what the phone allows', () => {
  assert.equal(enableStep(GRANTED), 'register');
  assert.equal(enableStep(ASKABLE), 'ask');
  assert.equal(enableStep(REFUSED), 'settings');
});

test('the Android channel is created before the permission is requested', async () => {
  const calls: string[] = [];
  const result = await askPermission({
    createChannel: async () => void calls.push('channel'),
    request: async () => {
      calls.push('request');
      return GRANTED;
    },
  });
  assert.deepEqual(calls, ['channel', 'request']);
  assert.deepEqual(result, GRANTED);
});

test('switching push off is remembered across app starts, and stops registration', async () => {
  const backend = memoryBackend();
  await createPushPrefs(backend).setOff(true);

  const prefs = await createPushPrefs(backend).read();
  assert.deepEqual(prefs, { hasAsked: false, isOff: true });
  assert.equal(shouldRegister({ isSignedIn: true, prefs, permission: GRANTED }), false);

  await createPushPrefs(backend).setOff(false);
  assert.deepEqual(await createPushPrefs(backend).read(), FRESH);
});

test('having asked is remembered across app starts', async () => {
  const backend = memoryBackend();
  await createPushPrefs(backend).markAsked();
  assert.deepEqual(await createPushPrefs(backend).read(), { hasAsked: true, isOff: false });
});

test('a tap is routed once, even when the same response is seen again', () => {
  const routed: unknown[] = [];
  const route = createTapRouter((destination) => routed.push(destination));

  route({ id: 'n-1', data: { link: '/order/BNB-2026-000001' } });
  route({ id: 'n-1', data: { link: '/order/BNB-2026-000001' } });
  route({ id: 'n-2', data: {} });

  assert.deepEqual(routed, [{ app: '/order/BNB-2026-000001' }, { app: '/notifications' }]);
});

/** A token source that answers at once, like a phone with signal. */
const now = (token: string) => async () => token;

test('the phone registers again when its token changes, or someone else signs in', async () => {
  const sent: string[] = [];
  const registrar = createRegistrar(async (token) => void sent.push(token));

  await registrar.register('user-a', now('ExponentPushToken[one]'));
  await registrar.register('user-a', now('ExponentPushToken[one]'));
  await registrar.register('user-a', now('ExponentPushToken[two]'));
  await registrar.register('user-b', now('ExponentPushToken[two]'));

  assert.deepEqual(sent, [
    'ExponentPushToken[one]',
    'ExponentPushToken[two]',
    'ExponentPushToken[two]',
  ]);
  assert.equal(await registrar.release(), 'ExponentPushToken[two]');
});

test('a phone with no token to give registers nothing', async () => {
  const sent: string[] = [];
  const registrar = createRegistrar(async (token) => void sent.push(token));
  await registrar.register('user-a', async () => null);
  assert.deepEqual(sent, []);
});

test('a registration that fails is tried again next time', async () => {
  let fail = true;
  const sent: string[] = [];
  const registrar = createRegistrar(async (token) => {
    if (fail) throw new Error('offline');
    sent.push(token);
  });

  await assert.rejects(registrar.register('user-a', now('ExponentPushToken[one]')));
  fail = false;
  await registrar.register('user-a', now('ExponentPushToken[one]'));
  assert.deepEqual(sent, ['ExponentPushToken[one]']);
});

test('after releasing, nothing registers until it is started again', async () => {
  const sent: string[] = [];
  const registrar = createRegistrar(async (token) => void sent.push(token));

  await registrar.register('user-a', now('ExponentPushToken[one]'));
  assert.equal(await registrar.release(), 'ExponentPushToken[one]');
  assert.equal(await registrar.release(), null);
  let fetched = 0;
  await registrar.register('user-a', async () => {
    fetched += 1;
    return 'ExponentPushToken[one]';
  });
  assert.equal(sent.length, 1);
  assert.equal(fetched, 0, 'a stopped registrar does not even ask the phone');

  registrar.start();
  await registrar.register('user-a', now('ExponentPushToken[one]'));
  assert.equal(sent.length, 2);
});

test('releasing waits for a request in flight, so its token is removed too', async () => {
  let land: () => void = () => undefined;
  const registrar = createRegistrar(() => new Promise<void>((resolve) => (land = resolve)));

  const registering = registrar.register('user-a', now('ExponentPushToken[one]'));
  await started();
  const released = registrar.release();
  land();
  await registering;

  assert.equal(await released, 'ExponentPushToken[one]');
});

test('a token still being fetched when released is never sent', async () => {
  const sent: string[] = [];
  let answer: (token: string) => void = () => undefined;
  const registrar = createRegistrar(async (token) => void sent.push(token));

  const registering = registrar.register(
    'user-a',
    () => new Promise<string>((resolve) => (answer = resolve)),
  );
  await started();
  const released = registrar.release();
  answer('ExponentPushToken[late]');
  await registering;

  assert.deepEqual(sent, []);
  assert.equal(await released, null);
});

test('a registration queued behind one in flight is not sent after a release', async () => {
  const sent: string[] = [];
  let land: () => void = () => undefined;
  const registrar = createRegistrar(async (token) => {
    sent.push(token);
    if (token === 'ExponentPushToken[one]') await new Promise<void>((resolve) => (land = resolve));
  });

  const first = registrar.register('user-a', now('ExponentPushToken[one]'));
  const queued = registrar.register('user-a', now('ExponentPushToken[two]'));
  await started();
  const released = registrar.release();
  land();
  await Promise.all([first, queued]);

  assert.deepEqual(sent, ['ExponentPushToken[one]']);
  assert.equal(await released, 'ExponentPushToken[one]');
});

test('a step that answers in time gives its answer', async () => {
  assert.equal(await within(Promise.resolve('ok'), 1000), 'ok');
});

test('a step that hangs is given up on, so sign-out cannot hang with it', async () => {
  await assert.rejects(within(new Promise(() => undefined), 5), /Timed out/);
});

test('sign-out removes this phone, then logs out, then clears the session', async () => {
  const calls: string[] = [];
  await signOutInOrder({
    token: 'ExponentPushToken[one]',
    removeDevice: async (token) => void calls.push(`remove ${token}`),
    logout: async () => void calls.push('logout'),
    clear: async () => void calls.push('clear'),
  });
  assert.deepEqual(calls, ['remove ExponentPushToken[one]', 'logout', 'clear']);
});

test('sign-out clears the session even when both requests fail', async () => {
  const calls: string[] = [];
  await signOutInOrder({
    token: 'ExponentPushToken[one]',
    removeDevice: async () => {
      calls.push('remove');
      throw new Error('offline');
    },
    logout: async () => {
      calls.push('logout');
      throw new Error('offline');
    },
    clear: async () => void calls.push('clear'),
  });
  assert.deepEqual(calls, ['remove', 'logout', 'clear']);
});

test('sign-out with no registered phone skips the removal', async () => {
  const calls: string[] = [];
  await signOutInOrder({
    token: null,
    removeDevice: async () => void calls.push('remove'),
    logout: async () => void calls.push('logout'),
    clear: async () => void calls.push('clear'),
  });
  assert.deepEqual(calls, ['logout', 'clear']);
});

test('a push tapped over the tabs goes back to them instead of stacking a second set', () => {
  const property = ['properties', '[code]'];
  for (const path of ['/notifications', '/saved', '/saved?show=searches', '/sell', '/sell/listings', '/sell/leads', '/sell/enquiries', '/sell/business', '/(properties)/(account)/account']) {
    assert.equal(tapMethod(property, path), 'dismissTo', path);
  }
  // Root screens open over the page, which stays behind them.
  assert.equal(tapMethod(property, '/requirements'), 'push');
  assert.equal(tapMethod(property, '/properties/PROP-2026-000001'), 'push');
  // Nothing to close in a tab, and a form or checkout is not thrown away.
  for (const from of [[], ['(properties)', '(home)'], ['(services)', '(find)', 'services', 'search'], ['checkout'], ['sell', 'property']]) {
    assert.equal(tapMethod(from, '/sell'), 'push', from.join('/'));
  }
});

test('a build without push never shows the card', () => {
  const fresh = { hasAsked: false, isOff: false };
  const unanswered = { granted: false, canAskAgain: true };
  assert.equal(shouldOffer(fresh, unanswered, false), false);
});
