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

const all = (node: unknown): Drawn[] => {
  if (Array.isArray(node)) return node.flatMap(all);
  if (typeof node !== 'object' || node === null || !('props' in node)) return [];
  const drawn = node as Drawn;
  return [drawn, ...Object.values(drawn.props).flatMap(all)];
};

/** The page as drawn, with the phone stood in for, for an account holding these projects. */
function page(mine: { projectCode: string }[] | undefined, user: { id: string } | null = { id: 'u1' }) {
  const { outputText } = ts.transpileModule(readFileSync(new URL('./ProjectDetail.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, jsxFactory: 'h', jsxFragmentFactory: 'null', target: ts.ScriptTarget.ES2022 },
  });
  const h = (type: unknown, props: object | null, ...children: unknown[]) => ({ type, props: { ...props, children } });
  const stands: Record<string, object> = {
    'react-native': { View: 'View', Text: 'Text', ScrollView: 'ScrollView', Share: {}, StyleSheet: { create: (styles: object) => styles } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    '@/lib/useBottomInset': { useBottomInset: () => 48 },
    '@/lib/theme': { pageEdge: 16, radius: {}, textStyles: {} },
    '@/features/ui/PhotoTop': { PHOTO_LAP: 0, PhotoTop: 'PhotoTop' },
    '@/features/reveals/ReportOrBlock': { ReportOrBlock: 'ReportOrBlock' },
    '@/features/reveals/useContact': { useContact: () => ({ state: { kind: 'loading' } }) },
    '@/features/ui/StickyAction': { StickyAction: 'StickyAction' },
    '@/lib/sessionContext': { useSession: () => ({ user }) },
    './AskCard': { AskCard: 'AskCard' },
    './projectPage': { projectPhotos: () => [], factsLine: () => '', talkWords: () => '' },
    './projectWords': { projectWords: () => ({ builder: '', price: '', stage: '' }) },
    './useProjects': { useMyProjects: () => ({ data: mine }) },
  };
  const exports: { ProjectDetail?: (props: object) => Drawn } = {};
  new Function('require', 'exports', 'h', outputText)((name: string) => stands[name] ?? anything(), exports, h);
  const drawn = all(
    exports.ProjectDetail?.({ project: { projectCode: 'PRJ-1', name: 'Green Acres', builder: { name: 'Patil Homes', slug: 'patil' }, media: [], configurations: [], listingCodes: [] }, now: new Date() }),
  );
  const types = drawn.map((each) => each.type);
  const content = drawn.find((each) => each.type === 'ScrollView')?.props.contentContainerStyle;
  return {
    types,
    ask: drawn.find((each) => each.type === 'AskCard')?.props.title,
    endSpace: (Object.assign({}, ...[content].flat()) as { paddingBottom?: number }).paddingBottom,
  };
}

test('a builder is not offered their own number, a message to themselves or a block on themselves', () => {
  const own = page([{ projectCode: 'PRJ-1' }]);
  assert.equal(own.ask, 'Your project');
  assert.equal(own.types.includes('StickyAction'), false);
  assert.equal(own.types.includes('ReportOrBlock'), false);
  // No footer, so the page itself keeps clear of the phone's own bar.
  assert.equal(own.endSpace, 24 + 48);
});

test('anyone else, and an unfinished check, can still ask the builder', () => {
  for (const drawn of [page([{ projectCode: 'PRJ-2' }]), page([]), page(undefined), page(undefined, null)]) {
    assert.equal(drawn.ask, 'Ask Patil Homes');
    assert.equal(drawn.types.includes('StickyAction'), true);
    assert.equal(drawn.types.includes('ReportOrBlock'), true);
    assert.equal(drawn.endSpace, 24);
  }
});
