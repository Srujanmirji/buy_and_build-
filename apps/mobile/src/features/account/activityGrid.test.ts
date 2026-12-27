import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import * as revealWords from '../reveals/revealWords.ts';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

/** Runs one file with the phone stood in for: node tests cannot load React Native. */
function load(file: string, stands: Record<string, object>) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const h = (type: unknown, given: object | null, ...children: unknown[]): Drawn => ({
    type,
    props: { ...given, children },
  });
  const exports: Record<string, (props: object) => Drawn> = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
  );
  return exports;
}

const all = (each: unknown): Drawn[] => {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  return [each as Drawn, ...all((each as Drawn).props.children)];
};

function numbersSeen(remaining: number): unknown {
  const { ActivityGrid } = load('./ActivityGrid.tsx', {
    'react-native': { StyleSheet: { create: (styles: object) => styles } },
    'expo-router': { useSegments: () => [] },
    '@/features/reveals/useReveals': {
      useRevealedList: () => ({ page: { remaining, quota: 5, rows: [] } }),
    },
    '@/features/reveals/revealWords': revealWords,
  });
  const drawn = ActivityGrid?.({ userId: 'u' });
  return all(drawn).find((each) => each.props.title === 'Numbers seen')?.props.detail;
}

test('"Numbers seen" says how many free numbers are left, in the reveal cards’ words', () => {
  assert.equal(numbersSeen(4), '4 free numbers left this month');
  assert.equal(numbersSeen(1), '1 free number left this month');
});
