/** What Material search and the product page ask the shelf for. The phone is stood in for: node tests cannot load React Native. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import type { Sku } from '@buybuild/contracts/types';
import { QueryClient, QueryObserver, type QueryObserverOptions } from '@tanstack/react-query';
import * as categoryList from './categoryList.ts';
import * as materialFilters from './materialFilters.ts';
import * as paging from './paging.ts';
import * as shelfLayout from './shelfLayout.ts';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

function load(path: string, stands: Record<string, object>): Record<string, unknown> {
  const { outputText } = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const anything = (): unknown =>
    new Proxy(function () {}, {
      get: (_target, key) => (key === Symbol.toPrimitive ? () => 1 : anything()),
      apply: () => anything(),
    });
  const exports: Record<string, unknown> = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({
      type,
      props: { ...props, children },
    }),
  );
  return exports;
}

const all = (each: unknown): Drawn[] => {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  const { props } = each as Drawn;
  return [each as Drawn, ...all(props.children), ...all(props.ListHeaderComponent)];
};

const react = { useState: (initial: unknown) => [initial, () => {}] };
const native = { StyleSheet: { create: (styles: object) => styles }, View: 'View' };

test('the counts stay through a filter change, but one search never shows those of another', async () => {
  const client = new QueryClient();
  const { useFacets } = load('./useCatalogue.ts', {
    react,
    '@/features/location/locationStore': { useLocation: () => ({ pincode: '580023' }) },
    '@tanstack/react-query': {
      infiniteQueryOptions: (options: unknown) => options,
      useQuery: (options: unknown) => options,
    },
    './paging': paging,
    './catalogue.client': { getFacets: async ({ q }: { q: string }) => `counts for ${q}` },
  });
  const ask = (q: string, inStock = false) =>
    (useFacets as (search: object, isWanted: boolean) => QueryObserverOptions)(
      { q, category: null, choices: { ...materialFilters.NO_CHOICES, inStock } },
      true,
    );
  const observer = new QueryObserver(client, ask('pipe'));
  const stop = observer.subscribe(() => {});
  await new Promise((done) => setTimeout(done, 5));
  assert.equal(observer.getCurrentResult().data, 'counts for pipe');

  observer.setOptions(ask('pipe', true));
  assert.equal(observer.getCurrentResult().isPlaceholderData, true);
  assert.equal(observer.getCurrentResult().data, 'counts for pipe');

  observer.setOptions(ask('white'));
  assert.equal(observer.getCurrentResult().data, undefined);
  stop();
  client.clear();
});

test('a search counts its categories without the types and brands a chip clears', () => {
  const asked: { search: unknown; isWanted: unknown }[] = [];
  const params = {
    q: 'pipe',
    category: 'steel',
    subcategory: 'tmt',
    brand: 'tata',
    inStock: 'true',
  };
  const { default: MaterialSearch } = load(
    '../../app/(materials)/(shop,categories)/material-search.tsx',
    {
      react: { ...react, useMemo: (make: () => unknown) => make(), useEffect: () => {} },
      'react-native': { ...native, FlatList: 'FlatList' },
      'expo-router': {
        router: {},
        Stack: { Screen: 'Screen' },
        useLocalSearchParams: () => params,
        useSegments: () => [],
      },
      '@/features/location/locationStore': { useLocation: () => ({ pincode: '580023' }) },
      '@/features/catalogue/categoryList': categoryList,
      '@/features/catalogue/materialFilters': materialFilters,
      '@/features/catalogue/shelfLayout': shelfLayout,
      '@/features/catalogue/grouping': { groupByProduct: () => [], mergeOptions: () => [] },
      '@/features/catalogue/SearchHeader': { SearchHeader: 'SearchHeader' },
      '@/features/catalogue/useCatalogue': {
        useShelf: () => ({ data: [] }),
        useShelfCount: () => ({ data: 0 }),
        useCategories: () => ({ data: [] }),
        useFacets: (search: unknown, isWanted: unknown) => {
          asked.push({ search, isWanted });
          return {
            data: {
              categories: [
                { slug: 'plumbing', name: 'Plumbing', count: 3, subcategories: [] },
                { slug: 'steel', name: 'Steel', count: 0, subcategories: [] },
                { slug: 'tiles', name: 'Tiles', count: 0, subcategories: [] },
              ],
            },
          };
        },
      },
    },
  );
  const header = all((MaterialSearch as () => unknown)()).find(
    (each) => each.type === 'SearchHeader',
  );
  const choices = { ...materialFilters.choicesFrom(params), types: [], brands: [] };
  assert.equal(choices.inStock, true);
  assert.deepEqual(asked, [{ search: { q: 'pipe', category: null, choices }, isWanted: true }]);
  assert.deepEqual(
    (header?.props.chips as { slug: string }[]).map(({ slug }) => slug),
    ['steel', 'plumbing'],
  );
});

test('"You may also need" shows the product’s category, and nothing when there is none to show', () => {
  const sku = (id: string) =>
    ({
      id,
      skuCode: id,
      name: id,
      category: 'steel',
      pricePaise: null,
      offerId: null,
      priceRange: null,
      group: null,
    }) as unknown as Sku;
  let rows: Sku[] | undefined;
  const asked: unknown[] = [];
  const { AlsoNeed } = load('./AlsoNeed.tsx', {
    react,
    'react-native': native,
    '@/features/location/locationStore': { useLocation: () => ({ pincode: '580023' }) },
    './ShelfCards': { ShelfTile: 'ShelfTile' },
    './shelfLayout': shelfLayout,
    './useCatalogue': {
      useShelf: (search: unknown) => {
        asked.push(search);
        return { data: rows };
      },
    },
  });
  const draw = () => (AlsoNeed as (props: object) => unknown)({ product: sku('bar') });
  // Loading or failed, then only the product itself.
  assert.equal(draw(), null);
  rows = [sku('bar')];
  assert.equal(draw(), null);
  rows = ['bar', 'a', 'b', 'c', 'd', 'e'].map(sku);
  const tiles = all(draw()).filter((each) => each.type === 'ShelfTile');
  assert.deepEqual(
    tiles.map((each) => (each.props.card as { name: string }).name),
    ['a', 'b', 'c', 'd'],
  );
  assert.deepEqual(asked[0], { q: '', category: 'steel' });
});
