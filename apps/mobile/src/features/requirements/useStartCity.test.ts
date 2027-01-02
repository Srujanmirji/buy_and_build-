import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

interface Given {
  chosen?: string;
  isChosenRead?: boolean;
  /** The account's city, null when it is loaded and has none. */
  profile?: string | null;
  isFetching?: boolean;
}

function startCity({ chosen, isChosenRead = true, profile, isFetching = false }: Given) {
  const { outputText } = ts.transpileModule(readFileSync(new URL('./useStartCity.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const stands: Record<string, object> = {
    react: { useState: (first: unknown) => [first, () => {}], useEffect: () => {} },
    '@/features/home/useCity': { useCity: () => ({ chosen: chosen ? { name: chosen } : null, isChosenRead }) },
    '@/features/account/useProfile': { useProfile: () => ({ data: profile === undefined ? undefined : { city: profile }, isFetching }) },
  };
  const exports: { useStartCity?: (userId: string | null) => string | undefined } = {};
  new Function('require', 'exports', outputText)((name: string) => stands[name], exports);
  return exports.useStartCity?.('u1');
}

test('a new requirement starts in the chosen city, else the account’s, else none', () => {
  assert.equal(startCity({ chosen: 'Hubballi', profile: 'Dharwad' }), 'Hubballi');
  assert.equal(startCity({ profile: 'Dharwad' }), 'Dharwad');
  assert.equal(startCity({}), '');
  assert.equal(startCity({ isChosenRead: false }), undefined);
  assert.equal(startCity({ isFetching: true }), undefined);
  // Already loaded without one: checking it again in the background holds nothing back.
  assert.equal(startCity({ profile: null, isFetching: true }), '');
});
