import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

interface Drawn {
  props: Record<string, unknown>;
}

const SCREEN = new URL('./InterestSent.tsx', import.meta.url);

/** Where "See the number" goes. React Native is stood in for: node tests cannot load it. */
function seeTheNumber(props: { sentTo: string; pageOf?: string; isInTab?: boolean }): string[] {
  const { outputText } = ts.transpileModule(readFileSync(SCREEN, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const did: string[] = [];
  const anything = (): unknown =>
    new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const stands: Record<string, object> = {
    'expo-router': {
      router: { push: (href: string) => did.push(href) },
      useFocusEffect: () => {},
    },
    'react-native': { StyleSheet: { create: (styles: object) => styles } },
    './tradePhotos': { tradeCut: () => null },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    '@/features/navigation/tabBarSpace': { PAGE_END: 14, useTabBarSpace: () => 0 },
    '@/lib/theme': { pageEdge: 16, radius: {}, textStyles: {} },
  };
  const h = (type: unknown, given: object | null, ...children: unknown[]) => ({
    type,
    props: { ...given, children },
  });
  const exports: { InterestSent?: (given: object) => Drawn } = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
  );
  const all = (each: unknown): Drawn[] => {
    if (Array.isArray(each)) return each.flatMap(all);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    return [each as Drawn, ...all((each as Drawn).props.children)];
  };
  const { sentTo, ...rest } = props;
  const drawn = exports.InterestSent?.({
    ...rest,
    provider: { listingCode: sentTo, businessName: 'Shop', category: 'plumbers' },
    area: null,
    work: 'Leak',
    onClose: () => did.push('close'),
  });
  const row = all(drawn).find((each) => each.props.title === 'See the number');
  (row?.props.onPress as () => void)();
  return did;
}

test('"See the number" from the business’s own page only closes', () => {
  assert.deepEqual(seeTheNumber({ sentTo: 'B', pageOf: 'B' }), ['close']);
});

test('"See the number" opens the business that was asked, not the page it was listed on', () => {
  assert.deepEqual(seeTheNumber({ sentTo: 'B', pageOf: 'A' }), ['close', '/services/B']);
  assert.deepEqual(seeTheNumber({ sentTo: 'B', isInTab: true }), ['close', '/services/B']);
});
