import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as sections from '../navigation/sections.ts';

const SCREEN = fileURLToPath(
  new URL('../../app/(properties,materials,services)/(account)/account.tsx', import.meta.url),
);

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const nameOf = (drawn: Drawn) => (typeof drawn.type === 'function' ? drawn.type.name : drawn.type);

/** The Account screen with React, the router and the session stood in for: node tests cannot load React Native. */
function accountScreen(section: string) {
  const phone = { user: { id: 'u1', phone: '+919845012345' } as object | null, pushed: [] as string[], blur: () => {}, unread: 0, asked: [] as unknown[] };
  const slots: unknown[] = [];
  let slot = 0;
  const useState = (initial: unknown) => {
    const mine = slot++;
    if (!(mine in slots)) slots[mine] = initial;
    return [slots[mine], (value: unknown) => void (slots[mine] = value)];
  };
  const stands: Record<string, object> = {
    react: { useState, useCallback: (each: unknown) => each },
    'expo-router': {
      router: { push: (href: string) => phone.pushed.push(href) },
      useSegments: () => [`(${section})`, '(account)', 'account'],
      useFocusEffect: (effect: () => (() => void) | void) => void (phone.blur = effect() ?? phone.blur),
    },
    'react-native': { StyleSheet: { create: (styles: object) => styles }, ScrollView: 'ScrollView', AccessibilityInfo: { announceForAccessibility: () => {} } },
    '@tanstack/react-query': { useQueryClient: () => ({ refetchQueries: async (what: unknown) => void phone.asked.push(what) }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0 }) },
    '@/lib/sessionContext': {
      useSession: () => ({ user: phone.user, isRestoring: false, uncheckedReason: null, signOut: async () => void (phone.user = null) }),
    },
    '@/features/navigation/sections': sections,
    '@/features/notifications/useNotifications': { useUnreadCount: (userId: string | null) => (userId === null ? 0 : phone.unread) },
    '@/features/account/AccountGuest': { AccountGuest: 'AccountGuest' },
    '@/lib/theme': { colors: {}, fonts: {}, radius: {}, textStyles: {} },
  };
  const { outputText } = ts.transpileModule(readFileSync(SCREEN, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, jsxFactory: 'h', jsxFragmentFactory: 'null', target: ts.ScriptTarget.ES2022 },
  });
  const h = (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({ type, props: { ...props, children } });
  const exports: { default?: () => Drawn } = {};
  new Function('require', 'exports', 'h', outputText)((name: string) => stands[name] ?? new Proxy({}, { get: () => () => 0 }), exports, h);

  const all = (each: unknown): Drawn[] => {
    if (Array.isArray(each)) return each.flatMap(all);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    return [each as Drawn, ...all((each as Drawn).props.children)];
  };
  /** Draws the screen as it is now and finds what matches. */
  const find = (matches: (drawn: Drawn) => boolean): Record<string, unknown> => {
    slot = 0;
    const found = all(exports.default?.()).find(matches);
    assert.ok(found);
    return found.props;
  };
  const own = ['Orders', 'Settings', 'PushRow', 'InboxRow', 'Open'];
  const opened = (drawn: Drawn): Drawn[] =>
    own.includes(String(nameOf(drawn))) ? all((drawn.type as (props: object) => Drawn)(drawn.props)).flatMap(opened) : [drawn];
  /** The rows drawn, with the screen's own cards opened up. */
  const rows = () => {
    slot = 0;
    return all(exports.default?.())
      .flatMap(opened)
      .filter((drawn) => nameOf(drawn) === 'Row');
  };
  return { phone, find, rows, signedOut: () => find((drawn) => drawn.type === 'AccountGuest') };
}

test('Sign in from Account comes back to the section it was tapped in', () => {
  for (const section of ['properties', 'materials', 'services']) {
    const { phone, signedOut } = accountScreen(section);
    phone.user = null;
    (signedOut().onSignIn as () => void)();
    assert.deepEqual(phone.pushed, [`/auth?next=${encodeURIComponent(`/(${section})/(account)/account`)}`]);
  }
});

test('deleting the account says so, once', () => {
  const { phone, find, signedOut } = accountScreen('properties');

  (find((drawn) => 'onDeleted' in drawn.props).onDeleted as () => void)();
  phone.user = null;
  assert.equal(signedOut().title, 'Your account is deleted');

  // Leaving the tab ends it: a later ordinary sign-out must not claim a deletion.
  phone.blur();
  assert.equal(signedOut().title, 'Hello');
});

test('Account opens the inbox from every section and says how many are unread', () => {
  for (const section of ['properties', 'materials', 'services']) {
    const { phone, rows } = accountScreen(section);
    // Exactly one: the phone's own settings are named apart from the inbox.
    const inbox = () => rows().filter((row) => row.props.label === 'Notifications');

    assert.deepEqual(inbox().map(({ props }) => [props.href, props.detail]), [['/inbox', undefined]], section);
    phone.unread = 2;
    assert.deepEqual(inbox().map(({ props }) => [props.href, props.detail]), [['/inbox', '2 unread']], section);

    // It opens in this section's own Account stack, so Back returns to Account.
    assert.ok(existsSync(SCREEN.replace('account.tsx', 'inbox.tsx')));

    phone.user = null;
    assert.deepEqual(inbox(), [], `${section}, signed out`);
  }
});

test('Account asks for an outdated profile each time it is looked at, so a changed number is not shown old', () => {
  const { phone, find } = accountScreen('properties');
  find(() => true);
  assert.deepEqual(phone.asked, [{ queryKey: ['profile'], stale: true }]);
});
