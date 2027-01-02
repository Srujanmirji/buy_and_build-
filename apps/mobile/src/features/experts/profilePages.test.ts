import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { sortWork } from '../trades/pastWork.ts';

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

/** The named parts a page draws, with what each is given. React Native is stood in for. */
function parts(file: string, name: string, given: object, stands: Record<string, object>) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const drawn = new Map<unknown, Record<string, unknown>>();
  const h = (type: unknown, props: Record<string, unknown> | null) => {
    drawn.set(type, props ?? {});
    return null;
  };
  const shared: Record<string, object> = {
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      useWindowDimensions: () => ({ fontScale: 1 }),
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0 }) },
    '@/features/ui/StatusBarCover': { useScrolled: () => ({ scrolling: {} }) },
    '@/lib/theme': { scale: 1, radius: {}, textStyles: {}, pageEdge: 16 },
    '@/lib/useBottomInset': { useBottomInset: () => 0 },
    '@/lib/useColors': { useColors: () => ({}) },
  };
  const exports: Record<string, (props: object) => unknown> = {};
  new Function('require', 'exports', 'h', outputText)(
    (module: string) => stands[module] ?? shared[module] ?? anything(),
    exports,
    h,
  );
  exports[name]?.(given);
  return drawn;
}

const interest = { sent: null, of: () => ({ isSending: false, error: null }) };
const provider = { listingCode: 'SRV-1', category: 'plumbing', about: '', alsoCategories: [] };
const profile = {
  credentials: 'ITI',
  languages: ['Kannada'],
  specializations: [],
  expertTypes: [],
};
const offerings = [{ id: '1', title: 'Bathroom fitting' }];
const plain = { id: 'a', title: 'No photo', imageUrl: '', year: 2026 };
const withPhoto = { id: 'b', title: 'Photo', imageUrl: '/photo.jpg', year: 2020 };

test('an expert’s page shows their past work, photos first, only when there is some', () => {
  const page = (portfolio: object[]) =>
    parts(
      './ExpertProfile.tsx',
      'ExpertProfile',
      { provider, profile, offerings, portfolio, onBack: () => {} },
      {
        '@/features/trades/pastWork': { sortWork },
        '@/features/trades/PastWorkRow': { PastWorkRow: 'PastWorkRow' },
        '@/features/trades/useSendInterest': { useSendInterest: () => interest },
        '@/features/reveals/useContact': { useContact: () => ({ state: { kind: 'locked' } }) },
        './expertSearch': {
          expertPlace: () => '',
          otherSpecializations: () => [],
          roleNames: () => [],
          rolesOf: () => [],
        },
      },
    ).get('PastWorkRow');
  assert.deepEqual(page([plain, withPhoto])?.work, [withPhoto, plain]);
  assert.equal(page([]), undefined);
});

test('a business’s page passes on the services and qualifications it was given', () => {
  const page = (data: object | undefined) =>
    parts(
      '../trades/BusinessPage.tsx',
      'BusinessPage',
      { provider, onBack: () => {} },
      {
        '@/features/experts/OfferingsCard': { OfferingsCard: 'OfferingsCard' },
        '@/features/experts/QualificationsCard': { QualificationsCard: 'QualificationsCard' },
        './useProviders': {
          useBusinessProfile: () => ({ data }),
          useBusinessViewer: () => 'customer',
          useOwnBusiness: () => undefined,
          usePastWork: () => ({ data: [] }),
        },
        './useSendInterest': { useSendInterest: () => interest },
      },
    );
  const filled = page({ offerings, profile });
  assert.deepEqual(filled.get('OfferingsCard')?.offerings, offerings);
  assert.deepEqual(filled.get('QualificationsCard')?.profile, profile);
  for (const without of [page(undefined), page({ offerings: [], profile: null })]) {
    assert.deepEqual(without.get('OfferingsCard')?.offerings, []);
    assert.equal(without.has('QualificationsCard'), false);
  }
});

test('after work is added or removed, the expert’s page loads again too', async () => {
  const again: unknown[] = [];
  const source = readFileSync(new URL('../trades/useOwnerPages.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports: { useReloadWork?: () => () => Promise<unknown> } = {};
  const queryClient = {
    invalidateQueries: ({ queryKey }: { queryKey: unknown[] }) => again.push(queryKey[0]),
  };
  new Function('require', 'exports', outputText)(
    (module: string) =>
      module === '@tanstack/react-query' ? { useQueryClient: () => queryClient } : {},
    exports,
  );
  await exports.useReloadWork?.()();
  assert.deepEqual(again, ['my-work', 'past-work', 'professional']);
});
