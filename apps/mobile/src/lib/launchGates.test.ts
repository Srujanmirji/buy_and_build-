/**
 * What must not be reachable in the launch build: the push ask, Premium, the
 * cart, checkout and orders. Each screen is loaded with React Native stood in
 * for (node tests cannot load it) and asked what it draws.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as sections from '../features/navigation/sections.ts';
import * as inbox from '../features/notifications/inbox.ts';
import * as purchaseFlow from '../features/premium/purchaseFlow.ts';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const h = (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({ type, props: { ...props, children } });

/** A source file, run with `stands` for its imports and `env` for its process. Unlisted imports answer anything. */
function load(path: string, stands: Record<string, object>, env: Record<string, string> = {}): Record<string, unknown> {
  const source = readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, jsxFactory: 'h', jsxFragmentFactory: 'null', target: ts.ScriptTarget.ES2022 },
  });
  // A function, so that it can be called, read from and drawn.
  const anything = (): unknown => new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const exports: Record<string, unknown> = {};
  new Function('require', 'exports', 'h', 'process', outputText)((name: string) => stands[name] ?? anything(), exports, h, { env });
  return exports;
}

const draw = (exports: Record<string, unknown>) => (exports.default as () => Drawn)();

const router = { Redirect: 'Redirect', router: {}, useLocalSearchParams: () => ({}), Stack: {} };
const NO_ORDERING = { '@/features/marketplace/materialsOrdering': { MATERIALS_ORDERING: false }, 'expo-router': router };

test('ordering is off unless a build turns it on', () => {
  assert.equal(load('features/marketplace/materialsOrdering.ts', {}).MATERIALS_ORDERING, false);
});

test('cart, checkout and orders send you to Materials, however they were opened', () => {
  for (const path of [
    'app/(materials)/(cart)/cart.tsx',
    'app/checkout.tsx',
    'app/(materials)/(orders)/orders/index.tsx',
    'app/(materials)/(orders)/order/[code].tsx',
  ]) {
    const drawn = draw(load(path, NO_ORDERING));
    assert.deepEqual([drawn.type, drawn.props.href], ['Redirect', '/materials'], path);
  }
});

test('with ordering on, the materials list sends you to Materials', () => {
  const list = 'app/(materials)/(list)/material-list.tsx';
  const drawn = draw(load(list, { ...NO_ORDERING, '@/features/marketplace/materialsOrdering': { MATERIALS_ORDERING: true } }));
  assert.deepEqual([drawn.type, drawn.props.href], ['Redirect', '/materials']);
});

test('an order named by a notification opens on the website instead', () => {
  assert.deepEqual(inbox.reachable({ app: '/order/BNB-1' }, false), { site: '/account/orders' });
});

const APP_JSON = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8')) as {
  expo: { extra: Record<string, unknown>; ios: { config?: { usesNonExemptEncryption?: boolean } }; plugins: (string | [string, unknown])[] };
};

test('the iPhone build asks Apple for no push permission and answers the encryption question', () => {
  const plugins = APP_JSON.expo.plugins.map((plugin) => (typeof plugin === 'string' ? plugin : plugin[0]));
  const gate = plugins.indexOf('./plugins/push-entitlement.js');
  // Expo runs the plugin listed last first, so the one that removes comes before the one that adds.
  assert.ok(gate !== -1 && gate < plugins.indexOf('expo-notifications'));
  assert.equal(APP_JSON.expo.ios.config?.usesNonExemptEncryption, false);
});

function pushDevice(env: Record<string, string>, extra: Record<string, unknown>, prompts: string[] = []) {
  const unanswered = async () => ({ granted: false, canAskAgain: true });
  return load(
    'features/notifications/pushDevice.ts',
    {
      'expo-constants': { __esModule: true, default: { expoConfig: { extra } }, ExecutionEnvironment: {} },
      'expo-notifications': {
        setNotificationHandler: () => {},
        getPermissionsAsync: unanswered,
        requestPermissionsAsync: () => (prompts.push('prompt'), unanswered()),
        setNotificationChannelAsync: async () => {},
        AndroidImportance: {},
      },
      './push': {
        createPushPrefs: () => ({}),
        createRegistrar: () => ({}),
        askPermission: (steps: { request: () => unknown }) => steps.request(),
      },
    },
    { EXPO_OS: 'ios', ...env },
  ) as { isPushAvailable: boolean; requestPermission: () => Promise<unknown> };
}

test('push is not asked for or offered until a build turns it on, even once a project id exists', () => {
  assert.equal(pushDevice({}, APP_JSON.expo.extra).isPushAvailable, false);
  assert.equal(pushDevice({}, { eas: { projectId: 'p1' } }).isPushAvailable, false);
  assert.equal(pushDevice({ EXPO_PUBLIC_PUSH: 'true' }, APP_JSON.expo.extra).isPushAvailable, true);
});

test('the phone’s own notification prompt cannot appear at launch', async () => {
  const prompts: string[] = [];
  await pushDevice({}, { eas: { projectId: 'p1' } }, prompts).requestPermission();
  assert.deepEqual(prompts, []);

  await pushDevice({ EXPO_PUBLIC_PUSH: 'true' }, { eas: { projectId: 'p1' } }, prompts).requestPermission();
  assert.deepEqual(prompts, ['prompt']);
});

test('no store product is configured unless a build names one', () => {
  assert.deepEqual(load('features/premium/productIds.ts', {}).PRODUCT_IDS, { viewer: '', owner: '' });
});

function premiumAccess(productIds: { viewer: string; owner: string }, isError: boolean) {
  const server = isError ? undefined : { isPurchasable: false, isOwnerPurchasable: false };
  const hooks = load('features/premium/useMembership.ts', {
    '@tanstack/react-query': {
      useQuery: ({ queryKey }: { queryKey: string[] }) =>
        queryKey[0] === 'premium' ? { data: server, isPending: false, isError } : { data: undefined, isPending: false, isError },
    },
    './productIds': { PRODUCT_IDS: productIds },
    './purchaseFlow': purchaseFlow,
  });
  return (hooks.usePremiumAccess as (userId: string) => { isVisible: boolean; couldNotCheck: boolean })('u1');
}

test('a failed check keeps Premium’s own Try again, but only in a build that can sell', () => {
  assert.equal(premiumAccess({ viewer: 'v', owner: '' }, true).couldNotCheck, true);
  assert.equal(premiumAccess({ viewer: '', owner: '' }, true).couldNotCheck, false);
  assert.equal(premiumAccess({ viewer: 'v', owner: '' }, false).couldNotCheck, false);
});

test('Premium opened by a link goes home while there is nothing to buy or manage', () => {
  const screen = load('app/premium.tsx', {
    'expo-router': router,
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' }, isRestoring: false }) },
    '@/features/premium/useMembership': { usePremiumAccess: () => ({ isChecking: false, isVisible: false }) },
    '@/lib/theme': { pageEdge: 24, textStyles: {} },
    'react-native': { StyleSheet: { create: (styles: object) => styles } },
  });
  const drawn = draw(screen);
  assert.deepEqual([drawn.type, drawn.props.href], ['Redirect', '/']);
});

test('Account shows no Premium, Orders or push row at launch', () => {
  const screen = load('app/(properties,materials,services)/(account)/account.tsx', {
    ...NO_ORDERING,
    react: { useState: (initial: unknown) => [initial, () => {}], useCallback: (each: unknown) => each },
    'expo-router': { ...router, useSegments: () => ['(properties)', '(account)', 'account'], useFocusEffect: () => {} },
    'react-native': { StyleSheet: { create: (styles: object) => styles }, ScrollView: 'ScrollView' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0 }) },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1', phone: '+919000000000' }, isRestoring: false, uncheckedReason: null, signOut: () => {} }) },
    '@/features/marketplace/useMaterialList': { useMaterialList: () => ({ list: { items: [] } }) },
    '@/features/navigation/sections': sections,
    '@/features/navigation/tabBarSpace': { PAGE_END: 14, useTabBarSpace: () => 0 },
    '@/features/notifications/pushDevice': { isPushAvailable: false },
    '@/features/notifications/useNotifications': { useUnreadCount: () => 0 },
    '@/features/premium/useMembership': { usePremiumAccess: () => ({ isVisible: false }) },
    '@/lib/theme': { colors: {}, textStyles: {} },
  });

  // Components written in the screen itself are opened up; imported ones are left as they are.
  const labels = (each: unknown): unknown[] => {
    if (Array.isArray(each)) return each.flatMap(labels);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    const { type, props } = each as Drawn;
    if (typeof type === 'function' && typeof type.name === 'string') return labels((type as (given: object) => unknown)(props));
    return [props.label, props.title, ...labels(props.children)];
  };
  const drawn = labels(draw(screen));

  assert.ok(drawn.includes('My listings'), 'the rows were read');
  for (const hidden of ['Premium', 'Orders', 'Push notifications', 'Notification settings']) {
    assert.ok(!drawn.includes(hidden), hidden);
  }
});

/** Every title drawn by the screen itself, whatever its imports are. */
const titles = (each: unknown): unknown[] => {
  if (Array.isArray(each)) return each.flatMap(titles);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  const { props } = each as Drawn;
  return [props.title, ...titles(props.children)];
};

test('the selling row manages the shop once this account’s shop is approved', () => {
  const rows = (hasShop: boolean) => {
    const screen = load('app/(properties,materials,services)/(account)/account.tsx', {
      ...NO_ORDERING,
      react: { useState: (initial: unknown) => [initial, () => {}], useCallback: (each: unknown) => each },
      'expo-router': { ...router, useSegments: () => ['(properties)', '(account)', 'account'], useFocusEffect: () => {} },
      'react-native': { StyleSheet: { create: (styles: object) => styles }, ScrollView: 'ScrollView' },
      '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1', phone: '+919000000000' }, isRestoring: false, uncheckedReason: null, signOut: () => {} }) },
      '@/features/marketplace/useMaterialList': { useMaterialList: () => ({ list: { items: [] } }) },
      '@/features/navigation/sections': sections,
      '@/features/navigation/tabBarSpace': { PAGE_END: 14, useTabBarSpace: () => 0 },
      '@/features/notifications/pushDevice': { isPushAvailable: false },
      '@/features/notifications/useNotifications': { useUnreadCount: () => 0 },
      '@/features/premium/useMembership': { usePremiumAccess: () => ({ isVisible: false }) },
      '@/features/seller/useSeller': { useHasShop: () => hasShop },
      '@/lib/theme': { colors: {}, textStyles: {} },
    });
    const labels = (each: unknown): unknown[] => {
      if (Array.isArray(each)) return each.flatMap(labels);
      if (typeof each !== 'object' || each === null || !('props' in each)) return [];
      const { type, props } = each as Drawn;
      if (typeof type === 'function' && typeof type.name === 'string') return labels((type as (given: object) => unknown)(props));
      return [props.title, ...labels(props.children)];
    };
    return labels(draw(screen)).filter((label) => label === 'Sell materials' || label === 'Manage your shop');
  };

  assert.deepEqual(rows(false), ['Sell materials']);
  assert.deepEqual(rows(true), ['Manage your shop']);
});

test('Notification settings opened by a link goes to Account while push is off', () => {
  const settings = (isPushAvailable: boolean) =>
    (load('features/account/NotificationSettings.tsx', {
      'expo-router': { ...router, useSegments: () => ['(materials)', '(account)', 'notification-settings'] },
      'react-native': { StyleSheet: { create: (styles: object) => styles } },
      '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' }, isRestoring: false, uncheckedReason: null }) },
      '@/features/navigation/sections': sections,
      '@/features/notifications/pushDevice': { isPushAvailable },
      '@/features/session/SessionGate': { SessionGate: 'SessionGate' },
    }).NotificationSettings as () => Drawn)();
  assert.deepEqual([settings(false).type, settings(false).props.href], ['Redirect', sections.accountPath(['(materials)'])]);
  assert.equal(settings(true).type, 'SessionGate');
});

test('a posted requirement offers no notifications while push is off', () => {
  const posted = (isPushAvailable: boolean) =>
    titles(
      (load('features/requirements/PostedPanel.tsx', {
        'react-native': { StyleSheet: { create: (styles: object) => styles }, View: 'View' },
        '@/features/notifications/pushDevice': { isPushAvailable },
        '@/features/notifications/PushProvider': { usePush: () => ({ isReady: true, isEnabled: false, isBlocked: false }) },
      }).PostedPanel as (props: object) => Drawn)({ requirement: { city: 'Hubballi' }, onAnother: () => {} }),
    );
  assert.ok(posted(false).includes('See homes that fit now'), 'the rows were read');
  assert.ok(!posted(false).includes('Turn on notifications'));
  assert.ok(posted(true).includes('Turn on notifications'));
});
