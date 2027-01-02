import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

const isDrawn = (each: unknown): each is Drawn =>
  typeof each === 'object' && each !== null && 'props' in each;

const anything = (): unknown =>
  new Proxy(function () {}, { get: () => anything(), apply: () => anything() });

/** Runs one file with the phone stood in for: node tests cannot load React Native. */
function load(file: string, stands: Record<string, object>) {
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
  const exports: Record<string, (props: object) => unknown> = {};
  new Function('require', 'exports', 'h', outputText)(
    (name: string) => stands[name] ?? anything(),
    exports,
    h,
  );
  return exports;
}

/** Every element of a drawing, with the file's own parts drawn too. */
function all(each: unknown): Drawn[] {
  if (Array.isArray(each)) return each.flatMap(all);
  if (!isDrawn(each)) return [];
  const own = typeof each.type === 'function' ? all(each.type(each.props)) : [];
  return [each, ...own, ...all(each.props.children)];
}

const settle = () => new Promise((done) => setImmediate(done));

/** The card on a phone whose player answers as `replaceAsync` says. */
function card(replaceAsync: () => Promise<void> = () => Promise.resolve()) {
  const calls: string[] = [];
  const heard: Record<string, (event: object) => void> = {};
  const phone = { isFocused: true, toState: (_state: string) => {} };
  const tell = (name: string, event: object = {}) => heard[name]?.(event);
  const player = {
    addListener: (name: string, listener: (event: object) => void) => {
      heard[name] = listener;
      return { remove: () => {} };
    },
    replaceAsync: (uri: string) => {
      calls.push(`load ${uri}`);
      return replaceAsync();
    },
    play: () => {
      calls.push('play');
      tell('playingChange', { isPlaying: true });
    },
    replay: () => calls.push('replay'),
    pause: () => {
      calls.push('pause');
      tell('playingChange', { isPlaying: false });
    },
  };
  // React's hooks, kept between drawings in the order they are called.
  const kept: unknown[] = [];
  const cleanups: ((() => void) | undefined)[] = [];
  let next = 0;
  const slot = (first: () => unknown) => {
    const at = next++;
    if (!(at in kept)) kept[at] = first();
    return at;
  };
  const react = {
    useRef: (first: unknown) => kept[slot(() => ({ current: first }))],
    useState: (first: unknown) => {
      const at = slot(() => first);
      const set = (to: unknown) => (kept[at] = typeof to === 'function' ? to(kept[at]) : to);
      return [kept[at], set];
    },
    useEffect: (run: () => (() => void) | undefined, needs: unknown[]) => {
      const at = slot(() => null);
      const before = kept[at] as unknown[] | null;
      if (before && needs.every((need, index) => need === before[index])) return;
      cleanups[at]?.();
      kept[at] = needs;
      cleanups[at] = run();
    },
  };
  const { ListingVoiceOver } = load('./ListingVoiceOver.tsx', {
    react,
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      AppState: {
        addEventListener: (_name: string, listener: (state: string) => void) => {
          phone.toState = listener;
          return { remove: () => {} };
        },
      },
      Text: 'Text',
      View: 'View',
    },
    'expo-router': { useIsFocused: () => phone.isFocused },
    'expo-video': { useVideoPlayer: () => player },
    '@/features/ui/Button': { Button: 'Button' },
    '@/lib/config': { API_BASE_URL: 'https://api.test' },
    '@/lib/images': {
      imageUri: (path: string | undefined, base: string) => (path ? base + path : null),
    },
    './detail/detailModel': { contactPoster: () => 'owner' },
    './detail/parts': { Section: 'Section' },
  });
  const draw = (voiceOver: object | null = { url: '/v1/voice' }) => {
    next = 0;
    return all(ListingVoiceOver?.({ listing: { voiceOver } }));
  };
  const button = () => {
    const props = draw().find(({ type }) => type === 'Button')?.props;
    assert.ok(props);
    return props as { label: string; isLoading: boolean; onPress: () => void };
  };
  const press = async () => {
    button().onPress();
    await settle();
  };
  const unmount = () => cleanups.forEach((clean) => clean?.());
  return { calls, phone, tell, draw, button, press, unmount };
}

test('a property without a recording says nothing about one', () => {
  assert.deepEqual(card().draw(null), []);
});

test('the recording is fetched on the first play only, and pauses', async () => {
  const { calls, draw, button, press } = card();
  assert.equal(draw()[0]?.props.title, 'Hear the owner describe this property');
  assert.equal(button().label, 'Play');
  assert.deepEqual(calls, []);
  await press();
  assert.equal(button().label, 'Pause');
  await press();
  assert.equal(button().label, 'Play');
  await press();
  assert.deepEqual(calls, ['load https://api.test/v1/voice', 'play', 'pause', 'play']);
});

test('a recording that has ended starts again from the beginning', async () => {
  const { calls, tell, button, press } = card();
  await press();
  tell('playToEnd');
  assert.equal(button().label, 'Play');
  await press();
  assert.deepEqual(calls.slice(-2), ['replay', 'play']);
});

test('it stops when the page or the app is left', async () => {
  const page = card();
  await page.press();
  page.phone.isFocused = false;
  page.draw();
  assert.equal(page.calls.at(-1), 'pause');
  const app = card();
  await app.press();
  app.phone.toState('background');
  assert.equal(app.calls.at(-1), 'pause');
});

test('leaving while it loads does not start it later', async () => {
  let loaded = () => {};
  const { calls, phone, draw, button, press } = card(
    () => new Promise((done) => (loaded = () => done())),
  );
  await press();
  assert.equal(button().isLoading, true);
  phone.isFocused = false;
  draw();
  loaded();
  await settle();
  assert.equal(calls.includes('play'), false);
  assert.equal(button().isLoading, false);
});

test('going back while it loads never plays the released player', async () => {
  let loaded = () => {};
  const { calls, press, unmount } = card(() => new Promise((done) => (loaded = () => done())));
  await press();
  unmount();
  loaded();
  await settle();
  assert.equal(calls.includes('play'), false);
});

test('a recording this phone cannot play says so, and trying again loads it again', async () => {
  const told = card();
  await told.press();
  told.tell('statusChange', { status: 'error' });
  for (const { calls, draw, button, press } of [
    told,
    await (async () => {
      const refused = card(() => Promise.reject(new Error('format')));
      await refused.press();
      return refused;
    })(),
  ]) {
    assert.equal(button().label, 'Try again');
    assert.match(JSON.stringify(draw()), /can’t be played on this phone/);
    const loads = calls.filter((call) => call.startsWith('load')).length;
    await press();
    assert.equal(calls.filter((call) => call.startsWith('load')).length, loads + 1);
  }
});

test('a plot sends the buyer to the architects among the experts', () => {
  const sent: unknown[] = [];
  const { ListingExtras } = load('./ListingExtras.tsx', {
    'expo-router': { router: { dismissTo: (to: unknown) => sent.push(to) } },
    'react-native': { StyleSheet: { create: (styles: object) => styles }, View: 'View' },
    './detail/detailModel': {
      contactPoster: () => 'owner',
      moreRows: () => [],
      ownTitle: () => '',
      pageKind: () => 'land',
    },
    './detail/parts': { Section: 'Section' },
    './IconRow': { IconRow: 'IconRow' },
    './listingDisplay': { listingPlace: () => '', mapsUrl: () => null },
    './listingPage': { youtubeLink: () => null },
    '@buybuild/utils/listing-details': { listingGroups: () => [] },
  });
  const rows = all(
    ListingExtras?.({ listing: { isAvailable: true }, plans: [], now: new Date(), bleed: {} }),
  ).filter(({ type }) => type === 'IconRow');
  const row = rows.find(({ props }) => props.note === 'Architects');
  (row?.props.onPress as () => void)();
  assert.deepEqual(sent, [{ pathname: '/experts', params: { type: 'architects' } }]);
});

test('the floor plans page sends the buyer to the same architects', () => {
  const sent: unknown[] = [];
  const page = load('../../app/properties/[code]/photos.tsx', {
    'expo-router': {
      Stack: { Screen: 'Screen' },
      router: { dismissTo: (to: unknown) => sent.push(to) },
      useLocalSearchParams: () => ({ code: 'BB-1', plans: '1' }),
    },
    'react-native': {
      StyleSheet: { create: (styles: object) => styles },
      Pressable: 'Pressable',
      ScrollView: 'ScrollView',
      Text: 'Text',
      View: 'View',
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    '@buybuild/utils/formatters': { listedAreaSqft: () => null },
    '@/features/estate/detail/detailModel': { contactPoster: () => 'owner', pageTitle: () => '' },
    '@/features/estate/detail/MediaFoot': { MediaFoot: 'MediaFoot', useCanContact: () => true },
    '@/features/estate/IconRow': { IconRow: 'IconRow' },
    '@/features/estate/listingPage': { mediaPhotos: () => [{ uri: 'plan' }] },
    '@/features/estate/NoteCard': { NoteCard: 'NoteCard' },
    '@/features/estate/PlanImage': { PlanImage: 'PlanImage' },
    '@/features/estate/useListings': { useListing: () => ({ data: { listingCode: 'BB-1' } }) },
    '@/features/ui/Icon': { Icon: 'Icon' },
    '@/features/ui/OverlapCard': { OverlapCard: 'OverlapCard' },
    '@/features/ui/ScreenHeader': { ScreenHeader: 'ScreenHeader', HeaderButton: 'HeaderButton' },
    '@/lib/theme': { pageEdge: 16, textStyles: {} },
    '@/lib/useColors': { useColors: () => ({}) },
  });
  const row = all(page.default?.({})).find(({ props }) => props.note === 'Ask an architect');
  (row?.props.onPress as () => void)();
  assert.deepEqual(sent, [{ pathname: '/experts', params: { type: 'architects' } }]);
});
