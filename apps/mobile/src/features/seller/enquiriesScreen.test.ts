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
    useState: (initial: unknown) => {
      const mine = slot++;
      if (!(mine in slots)) slots[mine] = initial;
      return [slots[mine], (value: unknown) => void (slots[mine] = value)];
    },
  };
  const stands: Record<string, object> = {
    react,
    'react-native': { StyleSheet: { create: (styles: object) => styles }, View: 'View' },
    'expo-router': { useLocalSearchParams: () => ({}), router: {}, Stack: { Screen: 'Screen' } },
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
      (name === '@buybuild/utils/enquiry-sends' ? { bySend: () => [] } : anything()),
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
  return { phone, hasSwitch };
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
