import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const PROVIDER = fileURLToPath(new URL('./sessionContext.tsx', import.meta.url));

/** The provider with React and the phone stood in for: node tests cannot load React Native. */
test('a session that ends by itself leaves nothing of theirs on the phone', () => {
  const done: string[] = [];
  const told: { ended?: () => void } = {};
  const stands: Record<string, object> = {
    react: {
      createContext: () => ({ Provider: 'Provider' }),
      useCallback: (each: unknown) => each,
      useEffect: (run: () => void) => void run(),
      useMemo: (make: () => unknown) => make(),
      useRef: (current: unknown) => ({ current }),
      useState: (initial: unknown) => [initial, () => {}],
      useContext: () => null,
    },
    'react/jsx-runtime': { jsx: () => null },
    'react-native': { AppState: {} },
    '@tanstack/react-query': {
      useQueryClient: () => ({
        clear: () => done.push('cache'),
        setQueryData: (key: string[], data: unknown[]) => done.push(`${key}=${data.length}`),
      }),
    },
    '@/features/estate/recent/recentHomes': {
      recentStore: { clear: async () => void done.push('viewed') },
    },
    '@/features/estate/compare/comparePicks': {
      picksStore: { clear: async () => void done.push('picks') },
      PICKS_KEY: ['compare-picks'],
    },
    '@/features/trades/listingDraft': {
      listingDraft: { clear: async () => void done.push('draft') },
    },
    '@/features/requirements/requirementDraft': {
      requirementDraft: { clear: async () => void done.push('requirement') },
    },
    './session': {
      onSessionCleared: (listener: (() => void) | null) => {
        if (listener) told.ended = listener;
      },
      readSessionToken: async () => null,
    },
  };
  const exports: Record<string, (props: object) => unknown> = {};
  const { outputText } = ts.transpileModule(readFileSync(PROVIDER, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  new Function('require', 'exports', 'process', outputText)(
    (name: string) => stands[name] ?? {},
    exports,
    process,
  );
  exports.SessionProvider?.({ children: null });
  told.ended?.();
  assert.deepEqual(done.sort(), [
    'cache',
    'compare-picks=0',
    'draft',
    'picks',
    'requirement',
    'viewed',
  ]);
});
