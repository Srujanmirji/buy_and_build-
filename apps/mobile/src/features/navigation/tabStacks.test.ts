import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const APP = fileURLToPath(new URL('../../app/', import.meta.url));
const SRC = fileURLToPath(new URL('../../', import.meta.url));

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

/** Runs one screen file with the router and hooks stood in for: node tests cannot load React Native. */
function load(file: string): Record<string, unknown> {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, jsxFactory: 'h', target: ts.ScriptTarget.ES2022 },
  });
  const real = createRequire(import.meta.url);
  const stand = (name: string): unknown => {
    if (name === 'expo-router') return { Stack: Object.assign(() => null, { Screen: () => null, displayName: 'Stack' }) };
    const path = `${name.replace('@/', SRC)}.tsx`;
    if (name === '@/features/navigation/TabStack') return load(path);
    if (name.startsWith('@/')) return new Proxy({}, { get: () => () => ({}) });
    return real(name);
  };
  const h = (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({ type, props: { ...props, children } });
  const exports: Record<string, unknown> = {};
  new Function('require', 'exports', 'h', outputText)(stand, exports, h);
  return exports;
}

/** Draws until the router's own Stack is reached. */
function stackOf(drawn: Drawn): Drawn {
  if ((drawn.type as { displayName?: string }).displayName === 'Stack') return drawn;
  return stackOf((drawn.type as (props: object) => Drawn)(drawn.props));
}

const screens = (children: unknown): Drawn[] =>
  [children].flat(Infinity).filter((each): each is Drawn => typeof each === 'object' && each !== null && 'props' in each);

/** Every tab group's stack: '(home,search)/_layout.tsx' is two, one for each. */
const tabStacks = readdirSync(APP, { recursive: true, encoding: 'utf8' })
  // Windows lists them with backslashes, which left nothing to test there.
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => /^\([^)]+\)\/\([^)]+\)\/_layout\.tsx$/.test(file))
  .flatMap((file) => {
    const parts = file.split('/');
    return (parts[1] ?? '').slice(1, -1).split(',').map((group) => ({ file, section: parts[0] ?? '', shared: parts[1] ?? '', group }));
  });

/** What each tab says it opens on, and the stack its layout draws. */
const drawn = tabStacks.map(({ file, section, shared, group }) => {
  const layout = load(APP + file);
  const settings = layout.unstable_settings as { anchor?: string } & Record<string, { anchor?: string } | undefined>;
  const anchor = settings[group]?.anchor ?? settings.anchor;
  const isScreen = [`(${group})`, shared].some((folder) => existsSync(`${APP}${section}/${folder}/${anchor}.tsx`));
  return { group, anchor, isScreen, stack: stackOf((layout.default as (props: object) => Drawn)({ segment: `(${group})` })) };
});

test('every tab opens on its own first screen, whatever else its stack names', () => {
  // Properties 4, Materials 6 (shop, categories, find, cart, orders, list), Services 3, Account 1. Materials'
  // Search tab, `(find)`, is new in page 2 and made this 13; List made Materials 6 and this 14.
  assert.equal(drawn.length, 14);
  // Expo Router opens a stack on `initialRouteName`, or else on the first screen named, before any it was not told of.
  const opensOn = drawn.map(({ group, anchor, stack }) => [
    group,
    stack.props.initialRouteName ?? screens(stack.props.children)[0]?.props.name ?? anchor,
  ]);
  assert.deepEqual(opensOn, drawn.map(({ group, anchor }) => [group, anchor]));
  assert.deepEqual(drawn.filter(({ isScreen }) => !isScreen).map(({ group }) => group), []);
});

test('every tab’s stack is told its first screen, so a screen named later cannot take over', () => {
  for (const { group, anchor, stack } of drawn) assert.equal(stack.props.initialRouteName, anchor, `the ${group} tab`);
});
