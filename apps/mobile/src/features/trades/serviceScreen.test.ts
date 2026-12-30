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
