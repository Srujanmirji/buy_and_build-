/** When the shop's enquiries are read again, and what a closed one offers. The phone is stood in for: node tests cannot load React Native. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import * as enquiries from './enquiries.ts';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

function load(path: string, stands: Record<string, object>): Record<string, unknown> {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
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
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({
      type,
      props: { ...props, children },
    }),
  );
  return exports;
}

const all = (each: unknown): Drawn[] => {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  return [each as Drawn, ...all((each as Drawn).props.children)];
};

test('the list is read again when its screen gains focus and when the app returns to the front', () => {
  const reads: unknown[] = [];
  let blur: () => void = () => {};
  let onAppState: ((state: string) => void) | null = null;
  const { useFreshEnquiries } = load('./useSeller.ts', {
    react: { useCallback: (each: unknown) => each },
    'react-native': {
      AppState: {
        addEventListener: (_event: string, listener: (state: string) => void) => {
          onAppState = listener;
          return { remove: () => void (onAppState = null) };
        },
      },
    },
    'expo-router': { useFocusEffect: (run: () => () => void) => void (blur = run()) },
    '@tanstack/react-query': {
      useQueryClient: () => ({
        invalidateQueries: (...asked: unknown[]) => void reads.push(asked),
      }),
    },
  });
  const read = [{ queryKey: ['seller-enquiries'] }, { cancelRefetch: false }];
  const become = (state: string) => onAppState?.(state);

  (useFreshEnquiries as () => void)();
  assert.deepEqual(reads, [read]);
  become('background');
  assert.equal(reads.length, 1);
  become('active');
  assert.deepEqual(reads, [read, read]);
  // Another screen is on top: this one asks for nothing.
  blur();
  become('active');
  assert.equal(reads.length, 2);
});

test('a push that arrives with the app open refreshes the inbox and the enquiries', () => {
  const keys: unknown[] = [];
  let arrive: () => void = () => {};
  const { PushProvider } = load('../notifications/PushProvider.tsx', {
    react: {
      createContext: () => ({ Provider: 'Provider' }),
      useState: (initial: unknown) => [typeof initial === 'function' ? null : initial, () => {}],
      useCallback: (each: unknown) => each,
      useMemo: (make: () => unknown) => make(),
      useEffect: (run: () => void) => run(),
    },
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      AppState: { addEventListener: () => ({ remove: () => {} }) },
    },
    'expo-notifications': {
      addPushTokenListener: () => ({ remove: () => {} }),
      addNotificationReceivedListener: (listener: () => void) => {
        arrive = listener;
        return { remove: () => {} };
      },
      useLastNotificationResponse: () => null,
    },
    'expo-router': { useSegments: () => [], useNavigationContainerRef: () => ({}) },
    '@tanstack/react-query': {
      useQueryClient: () => ({
        invalidateQueries: ({ queryKey }: { queryKey: unknown }) => void keys.push(queryKey),
      }),
    },
    '@/lib/sessionContext': { useSession: () => ({ user: null }) },
    './pushDevice': {
      createChannel: async () => {},
      isPushAvailable: false,
      pushPrefs: { read: async () => ({ hasAsked: true, isOff: false }) },
      pushRegistrar: { release: async () => {} },
      readPermission: async () => ({ granted: false, canAskAgain: false }),
    },
  });
  (PushProvider as (props: object) => unknown)({ children: null });
  keys.length = 0;
  arrive();
  assert.deepEqual(keys, [['notifications'], ['seller-enquiries']]);
});

test('a closed enquiry can still be called, and reopened', () => {
  const opened: string[] = [];
  const { EnquiryRow } = load('./EnquiryCards.tsx', {
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      View: 'View',
      Text: 'Text',
      useWindowDimensions: () => ({ fontScale: 1 }),
      Linking: { openURL: (url: string) => void opened.push(url) },
    },
    '@/features/account/BlockedSheet': {
      useBlockedGate: () => ({ stop: () => false, sheet: null }),
    },
    '@/features/ui/Button': { Button: 'Button' },
    '@/lib/theme': { textStyles: {}, radius: {}, stackFromScale: 1.3 },
    './enquiries': enquiries,
    './useSeller': { useSetEnquiryStatus: () => ({ isPending: false, error: null }) },
  });
  const row = {
    id: 'e1',
    status: 'closed',
    buyerName: 'Asha',
    buyerPhone: '+919800000000',
    pincode: '500001',
    productName: 'Cement',
    createdAt: '2026-12-30T05:00:00.000Z',
  };
  const buttons = all((EnquiryRow as (props: object) => unknown)({ rows: [row] })).filter(
    (each) => each.type === 'Button',
  );
  assert.deepEqual(
    buttons.map((each) => each.props.label),
    ['Call', 'Reopen'],
  );
  (buttons[0]?.props.onPress as () => void)();
  assert.deepEqual(opened, ['tel:+919800000000']);
});
