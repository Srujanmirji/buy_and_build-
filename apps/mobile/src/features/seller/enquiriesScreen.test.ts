/** The shop's Enquiries page as drawn, with the phone stood in for: node tests cannot load React Native. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import * as enquiries from './enquiries.ts';

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

function all(each: unknown): Drawn[] {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  const { children, ListHeaderComponent } = (each as Drawn).props;
  return [each as Drawn, ...all([children, ListHeaderComponent])];
}

/** The page, drawn as often as asked, with its state kept between drawings. */
function page() {
  const phone = { isEnabled: false, isFilterLoading: false };
  const slots: unknown[] = [];
  let slot = 0;
  const react = {
    useCallback: (callback: unknown) => callback,
    useState: (initial: unknown) => {
      const mine = slot++;
      if (!(mine in slots)) slots[mine] = initial;
      const set = (value: unknown) =>
        void (slots[mine] = typeof value === 'function' ? value(slots[mine]) : value);
      return [slots[mine], set];
    },
  };
  const marked: object[] = [];
  let leave = () => {};
  const stands: Record<string, object> = {
    react,
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      View: 'View',
      FlatList: 'FlatList',
    },
    'react-native-safe-area-context': {
      useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0 }),
    },
    '@/features/navigation/barMetrics': { BAR_HEIGHT: 0, tabBarBottom: () => 0 },
    '@/features/ui/UndoBar': { UndoBar: 'UndoBar' },
    './EnquiryCards': { EnquiryFeature: 'EnquiryFeature', EnquiryRow: 'EnquiryRow' },
    'expo-router': {
      useLocalSearchParams: () => ({}),
      useFocusEffect: (effect: () => () => void) => void (leave = effect()),
      router: {},
      Stack: { Screen: 'Screen' },
    },
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    '@/features/account/PushSwitch': { PushSwitch: 'PushSwitch' },
    '@/features/notifications/pushDevice': { isPushAvailable: true },
    '@/features/notifications/PushProvider': {
      usePush: () => ({ isReady: true, isEnabled: phone.isEnabled }),
    },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' }, uncheckedReason: null }) },
    '@/lib/theme': { textStyles: {}, pageEdge: 16 },
    './enquiries': enquiries,
    './useSeller': {
      useSetEnquiryStatus: () => ({
        mutate: (asked: object) => void marked.push(asked),
        reset: () => {},
        isPending: false,
        error: null,
      }),
      useHasShop: () => true,
      useFreshEnquiries: () => {},
      useEnquiries: () => ({
        data: phone.isFilterLoading ? undefined : { items: [], newCount: 0 },
        error: null,
      }),
    },
  };
  const { outputText } = ts.transpileModule(
    readFileSync(new URL('./EnquiriesPage.tsx', import.meta.url), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
        jsxFactory: 'h',
        jsxFragmentFactory: 'null',
        target: ts.ScriptTarget.ES2022,
      },
    },
  );
  const h = (type: unknown, props: object | null, ...children: unknown[]) => ({
    type,
    props: { ...props, children },
  });
  const exports: { EnquiriesPage?: () => Drawn } = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) =>
      stands[name] ??
      (name === '@buybuild/utils/enquiry-sends'
        ? { bySend: () => [[{ id: 'e1', status: 'new' }]] }
        : anything()),
    exports,
    h,
  );
  const hasSwitch = () => {
    // Twice, as React draws again after state set while drawing.
    slot = 0;
    exports.EnquiriesPage?.();
    slot = 0;
    return all(exports.EnquiriesPage?.()).some((each) => each.type === 'PushSwitch');
  };
  const draw = () => {
    slot = 0;
    return all(exports.EnquiriesPage?.());
  };
  /** The card says its enquiry was marked. */
  const mark = (status: string) => {
    const list = draw().find((each) => each.type === 'FlatList');
    const render = list?.props.renderItem as (row: object) => Drawn;
    const card = all(render({ item: [{ id: 'e1', status: 'new' }], index: 0 })).find(
      (each) => each.type === 'EnquiryFeature',
    );
    (card?.props.onMarked as (...given: string[]) => void)(status, 'e1', 'Asha');
  };
  const bar = () => draw().find((each) => each.type === 'UndoBar')?.props;
  return { phone, hasSwitch, mark, bar, marked, leave: () => leave() };
}

test('the alerts switch stays while a filter loads, and after it is turned on', () => {
  const { phone, hasSwitch } = page();
  assert.equal(hasSwitch(), true);
  phone.isFilterLoading = true;
  assert.equal(hasSwitch(), true);
  phone.isEnabled = true;
  assert.equal(hasSwitch(), true);
});

test('with alerts already on, no switch is offered', () => {
  const { phone, hasSwitch } = page();
  phone.isEnabled = true;
  assert.equal(hasSwitch(), false);
});

test('marking an enquiry called offers Undo, which makes it new again', () => {
  const { mark, bar, marked } = page();
  assert.equal(bar(), undefined);
  mark('called');
  assert.equal(bar()?.message, 'Marked Asha as called');
  (bar()?.onAction as () => void)();
  assert.deepEqual(marked, [{ enquiryId: 'e1', status: 'new' }]);
});

test('closing that enquiry takes the Undo away', () => {
  const { mark, bar } = page();
  mark('called');
  mark('closed');
  assert.equal(bar(), undefined);
});

test('leaving the page takes the Undo away', () => {
  const { mark, bar, leave } = page();
  mark('called');
  assert.ok(bar());
  leave();
  assert.equal(bar(), undefined);
});
