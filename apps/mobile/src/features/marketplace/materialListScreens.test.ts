/** "Your list" as drawn and sent, with the phone stood in for: node tests cannot load React Native. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
  type MutationObserverOptions,
} from '@tanstack/react-query';
import ts from 'typescript';
import * as materialList from './materialList.ts';

/** Anything a screen reaches for that the test does not care about. */
const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

/** Runs one file with what it imports stood in for. */
function load<T>(file: string, stands: Record<string, object>): T {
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

const ANSWER = {
  shops: [{ sellerId: 's1', businessName: 'Ravi Traders', sent: ['A'], alreadyAsked: ['B'] }],
  unavailable: [],
  soldByNone: ['C'],
};

test('a send answers at once, takes what was asked off the list and asks for both pages again', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const asked: string[] = [];
  // Both pages are on screen, and neither reload ever finishes.
  const stops = ['my-material-enquiries', 'listed-products'].map((key) => {
    client.setQueryData([key], []);
    return new QueryObserver(client, {
      queryKey: [key],
      staleTime: Infinity,
      queryFn: () => {
        asked.push(key);
        return new Promise<never>(() => {});
      },
    }).subscribe(() => {});
  });
  let list = materialList.addItem(
    materialList.addItem(materialList.addItem(materialList.EMPTY_LIST, 'A'), 'B'),
    'C',
  );
  const { useSendEnquiryList } = load<{
    useSendEnquiryList: () => MutationObserverOptions<typeof ANSWER, Error, void>;
  }>('./useMarketplace.ts', {
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useMutation: (options: object) => options,
    },
    './marketplace.client': { sendMaterialEnquiryList: async () => ANSWER },
    './materialList': materialList,
    './useMaterialList': {
      materialListStore: {
        change: async (edit: (current: typeof list) => typeof list) => void (list = edit(list)),
      },
    },
  });

  const send = new MutationObserver(client, useSendEnquiryList());
  let isAnswered = false;
  void send.mutate().then(() => (isAnswered = true));
  await new Promise((resolve) => setTimeout(resolve, 20));
  stops.forEach((stop) => stop());
  client.clear();

  assert.equal(isAnswered, true);
  assert.deepEqual(list.items, [['C', 0]]);
  assert.deepEqual(asked.sort(), ['listed-products', 'my-material-enquiries']);
});
