import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const SCREEN = new URL('../../app/sell/service.tsx', import.meta.url);

/** What `/sell/service` draws for a session. React Native is stood in for: node tests cannot load it. */
function drawn(session: { isRestoring: boolean; uncheckedReason: string | null }): string[] {
  const { outputText } = ts.transpileModule(readFileSync(SCREEN, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'Fragment',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const anything = (): unknown =>
    new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const stands: Record<string, object> = {
    'expo-router': { Stack: { Screen: 'Screen' }, useLocalSearchParams: () => ({}) },
    'react-native': { StyleSheet: { create: (styles: object) => styles }, View: 'View' },
    '@/features/account/useAccountBlock': { useAccountBlock: () => null },
    '@/features/session/SessionUnchecked': { SessionUnchecked: 'SessionUnchecked' },
    '@/features/ui/ScreenHeader': { ScreenHeader: 'ScreenHeader' },
    '@/lib/sessionContext': { useSession: () => ({ user: null, ...session }) },
    '@/lib/useColors': { useColors: () => ({}) },
  };
  const h = (type: unknown, given: object | null, ...children: unknown[]) => ({
    type,
    props: { ...given, children },
  });
  const exports: { default?: () => Drawn } = {};
  new Function('require', 'exports', 'h', 'Fragment', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
    'Fragment',
  );
  const names = (each: unknown): string[] => {
    if (Array.isArray(each)) return each.flatMap(names);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    const { type, props } = each as Drawn;
    const name = typeof type === 'function' ? type.name : String(type);
    return [name, ...names(props.children)];
  };
  return names(exports.default?.()).filter((name) => name !== 'Fragment' && name !== 'Screen');
}

test('a new listing form waits until the sign-in is known', () => {
  assert.deepEqual(drawn({ isRestoring: true, uncheckedReason: null }), []);
  assert.deepEqual(drawn({ isRestoring: false, uncheckedReason: 'No signal.' }), [
    'View',
    'ScreenHeader',
    'SessionUnchecked',
  ]);
  assert.deepEqual(drawn({ isRestoring: false, uncheckedReason: null }), ['NewBusiness']);
});

/** A Services page as drawn, with everything it imports stood in for. Returns every element's props by type. */
function page(screen: string, params: object, pushed: object[], tab = { isFocused: true }) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL(`../../app/(services)/${screen}`, import.meta.url), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.React,
        jsxFactory: 'h',
        jsxFragmentFactory: 'Fragment',
        target: ts.ScriptTarget.ES2022,
      },
    },
  );
  const anything = (): unknown =>
    new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const named = (...names: string[]) => Object.fromEntries(names.map((name) => [name, name]));
  const slots: unknown[] = [];
  let slot = 0;
  const stands: Record<string, object> = {
    react: {
      useState: (initial: unknown) => {
        const mine = slot++;
        if (!(mine in slots)) slots[mine] = initial;
        return [slots[mine], (next: unknown) => void (slots[mine] = next)];
      },
      useEffect: (run: () => void) => run(),
      useRef: () => ({ current: null }),
    },
    'expo-router': {
      Stack: { Screen: 'Screen' },
      router: { push: (to: object) => pushed.push(to), setParams: (next: object) => Object.assign(params, next) },
      useLocalSearchParams: () => params,
      useIsFocused: () => tab.isFocused,
    },
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      FlatList: 'FlatList',
      ScrollView: 'ScrollView',
      View: 'View',
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0, top: 0 }) },
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    '@/features/trades/useDirectoryArea': { useDirectoryArea: () => ({ areas: [] }) },
    '@/features/trades/useProviders': { useProviders: () => ({ error: null }) },
    '@/features/trades/tradeLayout': { searchChips: () => [], suggestedKinds: () => [] },
    '@/features/ui/SearchPill': named('SearchPill'),
    '@/features/ui/SectionTitle': named('SectionTitle'),
    '@/features/ui/StatusBarCover': { useScrolled: () => ({ scrolling: {} }) },
    '@/lib/theme': { pageEdge: 16, textStyles: {} },
    '@/lib/useColors': { useColors: () => ({}) },
    '@/lib/useKeyboardInset': { useKeyboardInset: () => 0 },
  };
  const h = (type: unknown, given: object | null, ...children: unknown[]) => ({
    type,
    props: { ...given, children },
  });
  const exports: { default?: () => Drawn } = {};
  new Function('require', 'exports', 'h', 'Fragment', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
    'Fragment',
  );
  const all = (each: unknown): Drawn[] => {
    if (Array.isArray(each)) return each.flatMap(all);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    const { props } = each as Drawn;
    return [each as Drawn, ...all([props.children, props.ListHeaderComponent])];
  };
  const draw = () => {
    slot = 0;
    return all(exports.default?.());
  };
  return (type: string) => {
    // Drawn twice: React draws again at once where a drawing changes its own state.
    draw();
    return draw().filter((each) => each.type === type).map((each) => each.props);
  };
}

test('the search bar on Services home asks Search for the keyboard', () => {
  const pushed: { params: { typing: string } }[] = [];
  const of = page('(pros)/services.tsx', {}, pushed);
  (of('SearchPill')[0]!.onPress as () => void)();
  assert.deepEqual(pushed.map(({ params }) => params.typing), ['1']);
});

test('Search focuses its box only when asked to', () => {
  const box = (params: object) => page('(find)/services/search.tsx', params, [])('SearchPill')[0]!;
  assert.equal(box({ typing: '1' }).autoFocus, true);
  assert.equal(box({}).autoFocus, false);
  assert.equal(box({ typing: '' }).autoFocus, false);
});

test('Search already open gets a new focused box on every tap of the search bar', () => {
  const params: { typing?: string } = {};
  const of = page('(find)/services/search.tsx', params, []);
  const box = () => of('SearchPill')[0]!;
  const keys = [box().key];
  for (const tap of [1, 2]) {
    params.typing = '1';
    keys.push(box().key);
    // Asked and answered: the flag is gone, and drawing again keeps the same box.
    assert.equal(params.typing, '');
    assert.equal(box().key, keys[tap]);
  }
  assert.equal(new Set(keys).size, 3);
});

test('Search behind another tab waits to be in front before it makes the focused box', () => {
  const params: { typing?: string } = { typing: '1' };
  const tab = { isFocused: false };
  const of = page('(find)/services/search.tsx', params, [], tab);
  const key = of('SearchPill')[0]!.key;
  assert.equal(params.typing, '1');
  tab.isFocused = true;
  assert.notEqual(of('SearchPill')[0]!.key, key);
  assert.equal(params.typing, '');
});

/** The styles of every view in one of the directory's parts at a text size. */
function viewStyles(file: string, name: string, fontScale: number): Record<string, unknown>[] {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'Fragment',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const anything = (): unknown =>
    new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const stands: Record<string, object> = {
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      View: 'View',
      useWindowDimensions: () => ({ fontScale }),
    },
    '@/lib/theme': { radius: {}, textStyles: {}, scale: 1, stackFromScale: 1.35 },
    '@/lib/useColors': { useColors: () => ({}) },
    './tradeLayout': { otherTrades: () => ['mason'] },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
  };
  const h = (type: unknown, given: object | null, ...children: unknown[]) => ({
    type,
    props: { ...given, children },
  });
  const exports: Record<string, (props: object) => Drawn> = {};
  new Function('require', 'exports', 'h', 'Fragment', outputText)(
    (each: string) => stands[each] ?? anything(),
    exports,
    h,
    'Fragment',
  );
  const all = (each: unknown): Drawn[] => {
    if (Array.isArray(each)) return each.flatMap(all);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    const { props } = each as Drawn;
    return [each as Drawn, ...all(props.children)];
  };
  return all(exports[name]!({ trades: ['mason'], trade: 'all', area: { city: null } }))
    .filter(({ type }) => type === 'View')
    .map(({ props }) => Object.assign({}, ...[props.style].flat(3).filter(Boolean)));
}

test('with large text the trade pictures are a plain column, and unchanged at the usual size', () => {
  const grid = (file: string, name: string, fontScale: number) =>
    viewStyles(file, name, fontScale).find((style) => style.columnGap === 10 || style.gap === 10 && style.flexDirection)!;
  for (const [file, name] of [['./WhatTheyDo.tsx', 'WhatTheyDo'], ['./NoMatch.tsx', 'NoMatch']] as const) {
    assert.equal(grid(file, name, 2).flexDirection, 'column');
    assert.equal(grid(file, name, 2).flexWrap, 'nowrap');
    assert.equal(grid(file, name, 1).flexDirection, 'row');
    assert.equal(grid(file, name, 1).flexWrap, 'wrap');
  }
  assert.ok(viewStyles('./WhatTheyDo.tsx', 'WhatTheyDo', 2).every((style) => style.flexBasis === undefined));
  assert.ok(viewStyles('./WhatTheyDo.tsx', 'WhatTheyDo', 1).some((style) => style.flexBasis === '47%'));
});
