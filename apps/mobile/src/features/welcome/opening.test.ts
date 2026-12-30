import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

/** Runs one file with React, the phone and the router stood in for: node tests cannot load React Native. */
function screen(file: string, stands: Record<string, object>) {
  const slots: unknown[] = [];
  const effects: { deps?: unknown[]; stop?: (() => void) | void }[] = [];
  let slot = 0;
  let turn = 0;
  let due: (() => void)[] = [];
  const react = {
    useState: (initial: unknown) => {
      const mine = slot++;
      if (!(mine in slots)) slots[mine] = typeof initial === 'function' ? initial() : initial;
      return [slots[mine], (value: unknown) => void (slots[mine] = value)];
    },
    useCallback: (each: unknown) => {
      slots[slot] ??= each;
      return slots[slot++];
    },
    useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
    useEffect: (run: () => (() => void) | void, deps?: unknown[]) => {
      const mine = turn++;
      const last = effects[mine];
      if (last && deps && last.deps?.every((each, index) => Object.is(each, deps[index]))) return;
      due.push(() => {
        last?.stop?.();
        effects[mine] = { deps, stop: run() };
      });
    },
  };
  const anything = (): unknown =>
    new Proxy(function () {}, { get: () => anything(), apply: () => anything() });
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      jsxFragmentFactory: 'null',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const h = (type: unknown, props: object | null, ...children: unknown[]): Drawn => ({
    type,
    props: { ...props, children },
  });
  const exports: Record<string, (props: object) => Drawn> = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => (name === 'react' ? react : (stands[name] ?? anything())),
    exports,
    h,
  );
  return (name: string, props: object = {}): Drawn => {
    slot = 0;
    turn = 0;
    due = [];
    const drawn = exports[name]?.(props);
    due.forEach((run) => run());
    assert.ok(drawn);
    return drawn;
  };
}
const all = (each: unknown): Drawn[] => {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  return [each as Drawn, ...all((each as Drawn).props.children)];
};

/** The logo over a finished page, with Reduce Motion on so it is made from the start. `did` is what its fade was told. */
function opening() {
  const phone = { asking: 0, did: [] as string[] };
  const draw = screen(fileURLToPath(new URL('./Opening.tsx', import.meta.url)), {
    'react-native': {
      StyleSheet: { absoluteFill: {} },
      Animated: {
        View: 'View',
        Value: class {
          setValue() {
            phone.did.push('snap back');
          }
        },
        timing: () => ({ start: () => phone.did.push('fade'), stop: () => phone.did.push('stop') }),
      },
    },
    '@tanstack/react-query': { useIsFetching: () => phone.asking },
    '@/lib/motion': { useReduceMotion: () => true },
    './LogoLoader': { LOGO_MADE_MS: 3000, LogoLoader: 'LogoLoader' },
  });
  const props = {
    queryClient: {},
    hasWords: true,
    isPageUp: true,
    onShown: () => {},
    onDone: () => {},
  };
  /** Twice, so a change made by an effect is drawn. */
  const show = () => {
    draw('Opening', props);
    return all(draw('Opening', props)).find((each) => each.type === 'LogoLoader')?.props;
  };
  return { phone, show };
}

test('a question asked once the logo has begun to fade does not bring it back', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { phone, show } = opening();
  show();
  t.mock.timers.tick(150);
  show();
  assert.equal(phone.did.at(-1), 'fade');

  phone.did = [];
  phone.asking = 1;
  assert.equal(show()?.isWaiting, false);
  assert.deepEqual(phone.did, []);
});

test('a question asked just before the fade still holds the logo', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { phone, show } = opening();
  show();
  t.mock.timers.tick(60);
  phone.asking = 1;
  assert.equal(show()?.isWaiting, true);
  t.mock.timers.tick(500);
  show();
  assert.notEqual(phone.did.at(-1), 'fade');
});

function launch({ path = '/', isPush = false }) {
  const draw = screen(fileURLToPath(new URL('../../app/_layout.tsx', import.meta.url)), {
    'react-native': {
      Appearance: { setColorScheme: () => {} },
      useColorScheme: () => 'light',
      StyleSheet: { create: (styles: object) => styles },
      View: 'View',
    },
    'expo-font': { useFonts: () => [true, null] },
    'expo-router': { usePathname: () => path, router: {}, DefaultTheme: { colors: {} } },
    'expo-splash-screen': { preventAutoHideAsync: () => {}, hide: () => {} },
    '@/features/welcome/Opening': { Opening: 'Opening' },
    '@/features/welcome/firstOpen': {
      createFirstOpen: () => ({
        isFirstOpen: () => ({ then: (set: (is: boolean) => void) => set(false) }),
      }),
    },
    '@/features/notifications/pushDevice': { isOpenedByPush: () => isPush },
  });
  const show = () => {
    draw('default');
    const drawn = all(draw('default'));
    return {
      logo: drawn.find((each) => each.type === 'Opening'),
      pages: drawn.find((each) => each.type === 'View')?.props,
    };
  };
  return show;
}

test('a screen reader cannot reach the page under the logo, and can once it has gone', () => {
  const show = launch({});
  const before = show();
  assert.ok(before.logo);
  assert.equal(before.pages?.accessibilityElementsHidden, true);
  assert.equal(before.pages?.importantForAccessibility, 'no-hide-descendants');
  (before.logo.props.onDone as () => void)();
  const after = show();
  assert.equal(after.logo, undefined);
  assert.equal(after.pages?.accessibilityElementsHidden, false);
  assert.equal(after.pages?.importantForAccessibility, 'auto');
});

test('a link or a tapped notification opens its page without the logo', () => {
  assert.ok(launch({})().logo);
  assert.equal(launch({ path: '/about' })().logo, undefined);
  assert.equal(launch({ isPush: true })().logo, undefined);
});
