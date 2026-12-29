import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as push from '../notifications/push.ts';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const h = (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({
  type,
  props: { ...props, children },
});

/** A screen or module with its imports stood in for: node tests cannot load React Native. */
function load(path: string, stands: Record<string, object>, tail = ''): Record<string, unknown> {
  const source = readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');
  const { outputText } = ts.transpileModule(source + tail, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const anything = (): unknown =>
    new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const exports: Record<string, unknown> = {};
  new Function('require', 'exports', 'h', 'process', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
    { env: {} },
  );
  return exports;
}

const all = (each: unknown): Drawn[] => {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  return [each as Drawn, ...all((each as Drawn).props.children)];
};

test('the app asks the server to end the other sessions', async () => {
  const asked: unknown[] = [];
  const client = load('features/account/account.client.ts', {
    '@/lib/api': {
      apiRequest: async (path: string, _parse: unknown, options: { method: string }) =>
        void asked.push([path, options.method]),
    },
  });
  await (client.logoutOtherSessions as () => Promise<void>)();
  assert.deepEqual(asked, [['/v1/auth/logout-others', 'POST']]);
});

test('Account asks first, then signs the other devices out and registers this phone again', () => {
  const calls: string[] = [];
  const logoutOtherSessions = () => {};
  const slots: unknown[] = [];
  let slot = 0;
  let options: { mutationFn?: unknown; onSettled?: () => void } = {};
  const screen = load(
    'app/(properties,materials,services)/(account)/account.tsx',
    {
      react: {
        useState: (initial: unknown) => {
          const mine = slot++;
          if (!(mine in slots)) slots[mine] = initial;
          return [slots[mine], (value: unknown) => void (slots[mine] = value)];
        },
        useCallback: (each: unknown) => each,
      },
      'react-native': {
        StyleSheet: { create: (styles: object) => styles },
        View: 'View',
        Text: 'Text',
      },
      '@tanstack/react-query': {
        useMutation: (given: typeof options) => {
          options = given;
          return {
            mutate: () => calls.push('mutate'),
            reset: () => calls.push('reset'),
            isPending: false,
            isSuccess: false,
            error: null,
          };
        },
      },
      '@/features/account/account.client': { logoutOtherSessions },
      '@/features/notifications/PushProvider': {
        usePush: () => ({ registerAgain: async () => void calls.push('register') }),
      },
      '@/features/ui/TextLink': { TextLink: 'TextLink' },
      '@/features/ui/ConfirmSheet': { ConfirmSheet: 'ConfirmSheet' },
      '@/lib/theme': { textStyles: {} },
    },
    '\nexports.SignOutOthers = SignOutOthers;',
  );
  const draw = () => {
    slot = 0;
    return all((screen.SignOutOthers as () => Drawn)());
  };
  const part = (type: string) => draw().find((drawn) => drawn.type === type)?.props;

  assert.equal(part('ConfirmSheet'), undefined);
  (part('TextLink')?.onPress as () => void)();
  assert.equal(
    part('ConfirmSheet')?.message,
    'Use this if you lost a phone or signed in on a shared computer. You stay signed in on this phone.',
  );
  (part('ConfirmSheet')?.onConfirm as () => void)();
  assert.equal(options.mutationFn, logoutOtherSessions);
  options.onSettled?.();
  assert.deepEqual(calls, ['reset', 'mutate', 'register']);
});

/** The push provider running for a signed-in person on a phone that allows alerts; answers what reached the server. */
async function sentAfterRegisteringAgain(isOff: boolean): Promise<string[]> {
  const sent: string[] = [];
  const registrar = push.createRegistrar(async (token) => void sent.push(token));
  const slots: unknown[] = [];
  const effects: (readonly unknown[] | undefined)[] = [];
  let slot = 0;
  let effect = 0;
  let due: (() => void)[] = [];
  const state = (initial: unknown) => {
    const mine = slot++;
    if (!(mine in slots))
      slots[mine] = typeof initial === 'function' ? (initial as () => unknown)() : initial;
    return [
      slots[mine],
      (next: unknown) =>
        void (slots[mine] =
          typeof next === 'function' ? (next as (was: unknown) => unknown)(slots[mine]) : next),
    ];
  };
  const { PushProvider } = load('features/notifications/PushProvider.tsx', {
    react: {
      createContext: () => ({ Provider: 'Provider' }),
      useState: state,
      useCallback: (each: unknown) => each,
      useMemo: (make: () => unknown) => make(),
      // Runs after the draw, and again only when what it depends on changes, as React does.
      useEffect: (run: () => void, deps?: readonly unknown[]) => {
        const mine = effect++;
        const before = effects[mine];
        effects[mine] = deps;
        if (!before || !deps || deps.some((each, index) => each !== before[index])) due.push(run);
      },
    },
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      AppState: { addEventListener: () => ({ remove: () => {} }) },
    },
    'expo-notifications': {
      addPushTokenListener: () => ({ remove: () => {} }),
      addNotificationReceivedListener: () => ({ remove: () => {} }),
      useLastNotificationResponse: () => null,
    },
    'expo-router': { useSegments: () => [], useNavigationContainerRef: () => ({}) },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
    './push': push,
    './pushDevice': {
      createChannel: async () => {},
      isPushAvailable: true,
      pushPrefs: { read: async () => ({ hasAsked: true, isOff }) },
      pushRegistrar: registrar,
      pushToken: async () => 'ExponentPushToken[one]',
      readPermission: async () => ({ granted: true, canAskAgain: true }),
    },
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const draw = async () => {
    slot = 0;
    effect = 0;
    const drawn = (PushProvider as (props: object) => Drawn)({ children: null });
    const run = due;
    due = [];
    run.forEach((each) => each());
    await settle();
    return drawn.props.value as { registerAgain: () => Promise<void> };
  };

  await draw();
  const value = await draw();
  await value.registerAgain();
  await draw();
  return sent;
}

test('registering again sends the same token, which the server no longer holds', async () => {
  assert.deepEqual(await sentAfterRegisteringAgain(false), [
    'ExponentPushToken[one]',
    'ExponentPushToken[one]',
  ]);
});

test('registering again sends nothing while alerts are off', async () => {
  assert.deepEqual(await sentAfterRegisteringAgain(true), []);
});
