/** The phone's own tab bar, which can be switched back on, so it has to carry what the drawn one does. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

test('the List tab shows how many products are on your list', () => {
  const stands: Record<string, object> = {
    react: { useState: () => [false, () => {}], useEffect: () => {} },
    'react-native': { useWindowDimensions: () => ({ width: 412, height: 900 }) },
    'expo-router/unstable-native-tabs': {
      NativeTabs: Object.assign(() => null, {
        Trigger: Object.assign(() => null, { Icon: 'Icon', Label: 'Label', Badge: 'Badge' }),
      }),
    },
    '@/features/cart/cartStore': { useCart: () => ({ count: 0 }) },
    '@/features/marketplace/useMaterialList': {
      useMaterialList: () => ({
        list: {
          items: [
            ['A', 0],
            ['B', 0],
          ],
        },
      }),
    },
    '@/lib/theme': { fonts: {}, textStyles: { tab: {} } },
    '@/lib/useColors': { useColors: () => ({}) },
    './tabs': { visibleTabs: () => [{ name: '(list)', label: 'List' }] },
  };
  const { outputText } = ts.transpileModule(
    readFileSync(new URL('./SectionTabsNative.tsx', import.meta.url), 'utf8'),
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
  const exports: { SectionTabsNative?: (props: object) => Drawn } = {};
  new Function('require', 'exports', 'h', outputText)(
    // The tab icons are pictures, which node cannot read.
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
  );
  const all = (each: unknown): Drawn[] => {
    if (Array.isArray(each)) return each.flatMap(all);
    if (typeof each !== 'object' || each === null || !('props' in each)) return [];
    return [each as Drawn, ...all((each as Drawn).props.children)];
  };
  const badge = all(exports.SectionTabsNative?.({ section: 'materials' })).find(
    (each) => each.type === 'Badge',
  );
  assert.deepEqual(badge?.props.children, ['2']);
});
