import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MutationObserver, QueryClient, type MutationObserverOptions } from '@tanstack/react-query';
import ts from 'typescript';

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

/** Runs one file with the phone stood in for: node tests cannot load React Native. */
function load<T = Record<string, (props?: object) => Drawn>>(
  file: string,
  stands: Record<string, object>,
): T {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const h = (type: unknown, props: object | null, ...children: unknown[]) => ({
    type,
    props: { ...props, children },
  });
  const exports = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
  );
  return exports as T;
}

const HOME = { listingCode: 'BB-1' };

interface Shortlist {
  isSaved: (code: string) => boolean;
  toggle: (listing: object) => void;
  setSaved: (listing: object, save: boolean) => void;
}

/** The saved list of a signed-in person whose every change the server refuses. */
function refusing(loaded?: { items: object[] }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (loaded) client.setQueryData(['shortlist', 'u1'], loaded);
  const told: string[][] = [];
  const running: Promise<unknown>[] = [];
  const refuse = () => Promise.reject(new Error('Try later.'));
  const { useShortlist: readList } = load<{ useShortlist: () => Shortlist }>('./useShortlist.ts', {
    'react-native': { Alert: { alert: (...words: string[]) => void told.push(words) } },
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useQuery: () => ({ data: undefined }),
      useMutation: (options: MutationObserverOptions<unknown, Error, unknown>) => ({
        mutate: (given: unknown) =>
          void running.push(new MutationObserver(client, options).mutate(given).catch(() => {})),
      }),
    },
    '@/features/reveals/useHiddenCodes': { useHiddenCodes: () => ({ listings: new Set() }) },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
    './estate.client': { saveListing: refuse, unsaveListing: refuse },
  });
  const settled = async () => {
    await Promise.all(running);
    const list = client.getQueryData(['shortlist', 'u1']);
    client.clear();
    return list;
  };
  return { list: readList(), told, settled };
}

test('a refused tap on a heart says why', async () => {
  const { list, told, settled } = refusing({ items: [] });
  list.toggle(HOME);
  await settled();
  assert.deepEqual(told, [['Not saved', 'Try later.']]);
});

test('the Saved tab reports its own refusals, so no alert is added', async () => {
  const { list, told, settled } = refusing({ items: [HOME] });
  list.setSaved(HOME, false);
  await settled();
  assert.deepEqual(told, []);
});

test('a refused save on a list that never loaded leaves the heart empty', async () => {
  const { list, settled } = refusing();
  list.toggle(HOME);
  assert.equal(await settled(), undefined);
});
