import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const PROVIDER = fileURLToPath(new URL('./sessionContext.tsx', import.meta.url));

/** The provider with React and the phone stood in for: node tests cannot load React Native. */
type Session = {
  signIn: (token: string, user: { id: string }) => Promise<void>;
  signOut: () => Promise<void>;
};

function provider() {
  const done: string[] = [];
  const told: { ended?: () => void; session?: Session } = {};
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
    'react/jsx-runtime': { jsx: (_type: unknown, props: { value: Session }) => void (told.session = props.value) },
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
      saveSessionToken: async () => {},
      clearSessionToken: async () => {},
    },
    '@/features/marketplace/useMaterialList': {
      materialListStore: {
        clear: async () => void done.push('list'),
        change: async (edit: (list: object) => { owner?: string }) => void done.push(`list of ${edit({}).owner}`),
      },
    },
    '@/features/marketplace/materialList': { claimList: (list: object, owner: string) => ({ ...list, owner }) },
    '@/features/notifications/push': {
      signOutInOrder: async () => {},
      within: (work: Promise<unknown>) => work,
    },
    '@/features/notifications/pushDevice': { tokenToRemove: async () => null },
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
  return { done, told };
}

test('a session that ends by itself leaves nothing of theirs on the phone', () => {
  const { done, told } = provider();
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

test('the materials list goes on sign-out and is claimed on sign-in, never dropped by an expired session', async () => {
  const { done, told } = provider();
  await told.session?.signIn('token', { id: 'u1' });
  assert.deepEqual(done, ['list of u1']);
  told.ended?.();
  assert.equal(done.includes('list'), false);
  await told.session?.signOut();
  assert.equal(done.filter((each) => each === 'list').length, 1);
});
