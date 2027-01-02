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
import * as filterChoices from './filterChoices.ts';
import * as layoutRules from '../account/layoutRules.ts';
import * as images from '../../lib/images.ts';
import { HOME_DEALS } from '../home/homeDeals.ts';
import { tabMethod } from '../navigation/sections.ts';
import { projectListParams, withWords } from '../projects/projectSearch.ts';
import { shopCategory } from '../marketplace/shopState.ts';
import * as pendingUnblock from '../reveals/pendingUnblock.ts';
import * as requirementForm from '../requirements/requirementForm.ts';
import { signInReturn } from '../trades/providerSearch.ts';
import * as deals from './deals.ts';
import * as listingPage from './listingPage.ts';
import * as searchFilters from './searchFilters.ts';
import { EMPTY_FILTERS } from './searchFilters.ts';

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
  error: { code: string; message: string } | null;
  clearError: () => void;
  removeGone: (code: string) => void;
  isSaved: (code: string) => boolean;
  toggle: (listing: object) => void;
  setSaved: (listing: object, save: boolean) => void;
}

/** The saved list of a signed-in person whose every change the server refuses. */
function refusing(loaded?: { items: object[]; noLongerListed?: object[] }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (loaded) client.setQueryData(['shortlist', 'u1'], loaded);
  const told: string[][] = [];
  const running: Promise<unknown>[] = [];
  const refuse = () => Promise.reject(new Error('Try later.'));
  // The hook's two changes, kept between reads in the order it makes them.
  const changes: MutationObserver<unknown, Error, unknown>[] = [];
  let next = 0;
  const { useShortlist: readList } = load<{ useShortlist: () => Shortlist }>('./useShortlist.ts', {
    'react-native': { Alert: { alert: (...words: string[]) => void told.push(words) } },
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useQuery: () => ({ data: undefined }),
      useMutation: (options: MutationObserverOptions<unknown, Error, unknown>) => {
        const change = (changes[next++] ??= new MutationObserver(client, options));
        return {
          ...change.getCurrentResult(),
          reset: () => change.reset(),
          mutate: (given: unknown) => void running.push(change.mutate(given).catch(() => {})),
        };
      },
    },
    '@/features/reveals/useHiddenCodes': { useHiddenCodes: () => ({ listings: new Set() }) },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
    './estate.client': { saveListing: refuse, unsaveListing: refuse },
    './listingCard': { cardTitle: () => '3 BHK flat, Area' },
    './listingPage': listingPage,
  });
  const settled = async () => {
    await Promise.all(running);
    const list = client.getQueryData(['shortlist', 'u1']);
    client.clear();
    return list;
  };
  const read = () => {
    next = 0;
    return readList();
  };
  return { list: read(), read, told, settled };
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

test('a refusal on the Saved tab names the home, and goes when it is cleared', async () => {
  const gone = { listingCode: 'BB-2', title: 'Quiet villa' };
  const changes: [(list: Shortlist) => void, string, string][] = [
    [(list) => list.setSaved(HOME, false), 'BB-1', '3 BHK flat, Area was not removed. Try later.'],
    [(list) => list.setSaved(HOME, true), 'BB-1', '3 BHK flat, Area was not saved again. Try later.'],
    [(list) => list.removeGone('BB-2'), 'BB-2', 'Quiet villa was not removed. Try later.'],
  ];
  for (const [change, code, message] of changes) {
    const { list, read, settled } = refusing({ items: [HOME], noLongerListed: [gone] });
    change(list);
    await settled();
    assert.deepEqual(read().error, { code, message });
    read().clearError();
    assert.equal(read().error, null);
  }
});

const isDrawn = (each: unknown): each is Drawn =>
  typeof each === 'object' && each !== null && 'props' in each;

/** Every element of a drawing, with the file's own parts drawn too. */
function all(each: unknown): Drawn[] {
  if (Array.isArray(each)) return each.flatMap(all);
  if (!isDrawn(each)) return [];
  const own = typeof each.type === 'function' ? all(each.type(each.props)) : [];
  return [each, ...own, ...all(each.props.children)];
}

const PHOTO = '/v1/listings/photos/00000000-0000-0000-0000-000000000000';
const home = { listingCode: 'BB-1', coverImageUrl: PHOTO, localityPublic: 'Area', city: 'City' };
const words = () => 'words';

/** The phone, as far as the drawings below ask it. */
const phone = {
  'react-native': {
    StyleSheet: { create: (styles: object) => styles, absoluteFill: {} },
    useWindowDimensions: () => ({ width: 412, fontScale: 1 }),
    View: 'View',
    Text: 'Text',
    ScrollView: 'ScrollView',
    FlatList: 'FlatList',
  },
  '@/lib/theme': { scale: 1, textStyles: {}, radius: {}, pageEdge: 16 },
  '@/lib/config': { API_BASE_URL: 'https://api.test' },
  '@/lib/images': images,
  '@/features/ui/Photo': { Photo: 'Photo' },
};

const SMALL = `https://api.test${PHOTO}?w=480`;
const photos = (drawn: unknown) =>
  all(drawn)
    .filter((each) => each.type === 'Photo')
    .map((each) => each.props.source);

/** React, for a screen drawn more than once: state is kept between drawings. */
function hooks() {
  const slots: unknown[] = [];
  let slot = 0;
  return {
    again: () => void (slot = 0),
    react: {
      useState: (initial: unknown) => {
        const mine = slot++;
        if (!(mine in slots)) slots[mine] = typeof initial === 'function' ? initial() : initial;
        const set = (value: unknown) =>
          void (slots[mine] = typeof value === 'function' ? value(slots[mine]) : value);
        return [slots[mine], set];
      },
    },
  };
}

/** The Saved tab holding one home that has been sold, unless given others. */
function savedTab(
  isReduced = false,
  data: object = { items: [{ ...home, isAvailable: false }] },
  failed: { code: string; message: string } | null = null,
  device: object = phone,
) {
  const scrolled: object[] = [];
  const told: string[] = [];
  // The tab keeps the home that can still be taken back, for the count on its switch.
  let held: { title: string } | null = null;
  let leave = () => {};
  const { react, again } = hooks();
  const { SavedHomes } = load('./SavedHomes.tsx', {
    ...device,
    react: {
      ...react,
      useCallback: (fn: unknown) => fn,
      useEffect: () => {},
      useRef: () => ({
        current: { scrollToOffset: (given: object) => void scrolled.push(given) },
      }),
    },
    'expo-router': { useFocusEffect: (shown: () => () => void) => void (leave = shown()) },
    '@/lib/motion': { useReduceMotion: () => isReduced },
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    './useShortlist': {
      useShortlist: () => ({
        query: { data },
        setSaved: () => {},
        removeGone: (code: string) => void told.push(code),
        error: failed,
        clearError: () => void (failed = null),
      }),
    },
    './listingPage': listingPage,
    '@/features/reveals/pendingUnblock': pendingUnblock,
    './listingDisplay': {
      listingPlace: words,
      priceParts: () => ({ amount: '1', per: 'a month' }),
      unavailableLabel: words,
    },
    './listingCard': { homeName: words, cardTitle: words },
    '@/features/ui/UndoBar': { UndoBar: 'UndoBar' },
  });
  const draw = () => {
    again();
    const drawn = all(SavedHomes?.({ held, onHold: (each: typeof held) => void (held = each) }));
    const list = drawn.find((each) => each.type === 'FlatList')?.props as {
      data: unknown[];
      renderItem: (given: { item: unknown; index: number }) => Drawn;
    };
    const rows = list.data.map((item, index) => list.renderItem({ item, index }));
    return { drawn, rows };
  };
  const fail = (error: typeof failed) => void (failed = error);
  return Object.assign(draw, { scrolled, told, fail, leave: () => leave() });
}

test('a sold home on the Saved tab asks for the small photo', () => {
  assert.deepEqual(photos(savedTab()().rows), [SMALL]);
});

test('a rented-out home on the Saved tab still says its rent is a month', () => {
  const row = savedTab()().rows.find((each) => each.props.onRemove);
  assert.match(String(row?.props.label), /1 a month, /);
  const drawn = all(row).filter((each) => each.type === 'Text');
  assert.ok(drawn.some((each) => [each.props.children].flat(3).join('') === ' a month'));
});

test('a home that could not be removed is not also said to be removed', () => {
  const draw = savedTab();
  const has = (type: string) => draw().drawn.some((each) => each.type === type);
  (draw().rows.find((each) => each.props.onRemove)?.props.onRemove as () => void)();
  assert.equal(has('UndoBar'), true);
  draw.fail({ code: 'BB-1', message: 'Try later.' });
  assert.equal(has('UndoBar'), false);
});

test('the row of other homes asks for small photos', () => {
  const { HomeStrip } = load('./detail/HomeStrip.tsx', {
    ...phone,
    '../listingDisplay': { priceParts: () => ({ amount: '1' }) },
    '../listingCard': { homeName: words },
  });
  const strip = HomeStrip?.({ items: [home], bleed: { left: 0, right: 0 } });
  assert.deepEqual(photos(strip), [SMALL]);
});

test('compare columns ask for small photos', () => {
  const { CompareTable } = load('./compare/CompareTable.tsx', {
    ...phone,
    '@/features/estate/listingCard': { homeName: words },
    '@/features/estate/listingDisplay': { priceParts: () => ({ amount: '1' }), postedBy: words },
    './compareModel': {
      compareGroups: () => [],
      compareNoun: words,
      compareTitle: words,
      inShort: () => '',
      seeLabel: words,
    },
  });
  const listing = { ...home, isAvailable: true };
  assert.deepEqual(photos(CompareTable?.({ listings: [listing, listing] })), [SMALL, SMALL]);
});

/** The buttons an empty page offers, by their words. */
const offered = (drawn: unknown) =>
  all(drawn).flatMap((each) => {
    const action = each.props.action as { label: string } | undefined;
    if (action) return [action.label];
    return each.type === 'Button' ? [each.props.label] : [];
  });

test('no answers from buyers offers the board, keeping the filters it had', () => {
  const went: unknown[][] = [];
  const answers = load<{ default: () => Drawn }>('../../app/requirements/answers.tsx', {
    ...phone,
    '@/features/requirements/BoardNothing': { BoardNothing: 'BoardNothing' },
    '@/lib/useBottomInset': { useBottomInset: () => 0 },
    '@/features/requirements/useRequirements': {
      useRequirementAnswers: () => ({ data: [], isPending: false, error: null }),
    },
    'expo-router': { useNavigation: () => ({ popTo: (...given: unknown[]) => void went.push(given) }) },
  });
  const list = all(answers.default()).find((each) => each.type === 'FlatList');
  const empty = (list?.props.ListEmptyComponent as () => Drawn)();
  assert.deepEqual(offered(empty), ['See the board']);
  const nothing = all(empty).find((each) => each.props.action);
  (nothing?.props.action as { onPress: () => void }).onPress();
  assert.deepEqual(went, [['board', undefined, { merge: true }]]);
});

test('no numbers seen offers homes to browse, and goes back to them from another section', () => {
  const went: unknown[][] = [];
  const { RevealedNumbers } = load('../reveals/RevealedNumbers.tsx', {
    ...phone,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    '@/features/ui/StatusBarCover': { useScrolled: () => ({}) },
    '@/features/ui/HousePanel': { HousePanel: 'HousePanel' },
    '@/features/ui/Button': { Button: 'Button' },
    '@/lib/sessionContext': {
      useSession: () => ({ user: { id: 'u1' }, isRestoring: false, uncheckedReason: null }),
    },
    './useReveals': {
      useRevealedList: () => ({ page: { rows: [], remaining: 5, quota: 5 }, error: null }),
    },
    'expo-router': {
      Stack: { Screen: 'Screen' },
      useSegments: () => ['(materials)', '(account)', 'revealed'],
      router: {
        push: (...to: unknown[]) => went.push(['push', ...to]),
        dismissTo: (...to: unknown[]) => went.push(['dismissTo', ...to]),
      },
    },
    '@/features/navigation/sections': { tabMethod, accountPath: () => '/account' },
  });
  const page = RevealedNumbers?.({});
  assert.deepEqual(offered(page), ['Browse homes']);
  const button = all(page).find((each) => each.type === 'Button');
  (button?.props.onPress as () => void)();
  assert.deepEqual(went, [['dismissTo', '/discover', { withAnchor: true }]]);
});

test('a material no shop sells offers to ask our team', () => {
  const shops = load<{ default: () => Drawn }>('../../app/material/[code]/shops.tsx', {
    ...phone,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    'expo-router': {
      Stack: { Screen: 'Screen' },
      useLocalSearchParams: () => ({ code: 'SKU-1' }),
    },
    '@/lib/useBottomInset': { useBottomInset: () => 0 },
    '@/features/catalogue/useCatalogue': { useProduct: () => ({ data: {} }) },
    '@/features/catalogue/grouping': {
      groupByProduct: () => [{ product: { skuCode: 'SKU-1', name: 'Sand' } }],
    },
    '@/features/location/locationStore': { useLocation: () => ({ pincode: '580020' }) },
    '@/features/marketplace/useMarketplace': {
      useProductSellers: () => ({ state: { kind: 'none' } }),
    },
    '@/features/marketplace/useEnquirySheet': { useEnquirySheet: () => ({}) },
    '@/features/marketplace/enquiry': { MAX_SELLERS: 5 },
    '@/features/ui/ScreenState': { ScreenState: 'ScreenState' },
  });
  assert.deepEqual(offered(shops.default()), ['Ask our team']);
});

test('Undo scrolls without motion when the phone asks for less', () => {
  for (const isReduced of [false, true]) {
    const draw = savedTab(isReduced);
    const row = all(draw().rows).find((each) => each.props.onRemove);
    (row?.props.onRemove as () => void)();
    const bar = draw().drawn.find((each) => each.type === 'UndoBar');
    (bar?.props.onAction as () => void)();
    assert.deepEqual(draw.scrolled, [{ offset: 0, animated: !isReduced }]);
  }
});

test('Undo is gone once Saved homes has been left', () => {
  const draw = savedTab();
  const hasUndo = () => draw().drawn.some((each) => each.type === 'UndoBar');
  const row = all(draw().rows).find((each) => each.props.onRemove);
  (row?.props.onRemove as () => void)();
  assert.equal(hasUndo(), true);
  draw.leave();
  assert.equal(hasUndo(), false);
});

test('a home no longer listed can be taken back, and the server is told once the list is left', () => {
  const gone = (listingCode: string) => ({
    listingCode,
    title: `Home ${listingCode}`,
    localityPublic: 'Area',
    city: 'City',
    reason: 'expired',
  });
  const draw = savedTab(false, { items: [], noLongerListed: [gone('BB-2'), gone('BB-3')] });
  const removeFirst = () =>
    (draw().rows.find((each) => each.props.onRemove)?.props.onRemove as () => void)();
  const bar = () => draw().drawn.find((each) => each.type === 'UndoBar');
  const left = () => draw().rows.filter((each) => each.props.onRemove).length;

  removeFirst();
  assert.equal(bar()?.props.message, 'Removed Home BB-2');
  assert.equal(left(), 1);
  (bar()?.props.onAction as () => void)();
  assert.equal(bar(), undefined);
  assert.equal(left(), 2);
  assert.deepEqual(draw.told, []);

  removeFirst();
  draw.leave();
  assert.equal(bar(), undefined);
  assert.deepEqual(draw.told, ['BB-2']);
});

test('removing a home puts away what was said about the one before', () => {
  const sold = { items: [{ ...home, isAvailable: false }] };
  const stub = { listingCode: 'BB-2', title: 'Home', localityPublic: 'Area', city: 'City' };
  const unlisted = { items: [], noLongerListed: [{ ...stub, reason: 'expired' }] };
  for (const data of [sold, unlisted]) {
    const draw = savedTab(false, data, { code: 'BB-9', message: 'Try later.' });
    const said = () => draw().drawn.filter((each) => each.props.accessibilityRole === 'alert').length;
    assert.equal(said(), 1);
    (draw().rows.find((each) => each.props.onRemove)?.props.onRemove as () => void)();
    assert.equal(said(), 0);
    assert.equal(draw().drawn.some((each) => each.type === 'UndoBar'), true);
  }
});

test('a removed saved search can be taken back before the server is told', () => {
  const sent: string[] = [];
  const { react, again } = hooks();
  const { SavedSearches } = load('./SavedSearches.tsx', {
    ...phone,
    react: { ...react, useCallback: (fn: unknown) => fn, useEffect: () => {} },
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    '@/features/ui/UndoBar': { UndoBar: 'UndoBar' },
    '@/features/reveals/pendingUnblock': pendingUnblock,
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
    './useSavedSearches': {
      useSavedSearches: () => ({ data: [{ id: 's1' }] }),
      useSavedSearchActions: () => ({
        remove: { mutate: (id: string) => void sent.push(id), reset: () => {} },
      }),
    },
    './savedCards': { searchCardWords: () => ({ heading: 'Homes' }) },
  });
  // The Saved tab keeps the held search, for the count on its switch.
  let waiting: unknown = null;
  const draw = () => {
    again();
    const drawn = all(SavedSearches?.({ held: waiting, onHold: (search: unknown) => void (waiting = search) }));
    return {
      rows: drawn.find((each) => each.type === 'FlatList')?.props.data as { id: string }[],
      list: drawn.find((each) => each.type === 'FlatList')?.props as {
        renderItem: (given: { item: unknown }) => Drawn;
      },
      bar: drawn.find((each) => each.type === 'UndoBar'),
    };
  };

  const first = draw();
  (first.list.renderItem({ item: first.rows[0] }).props.onRemove as () => void)();
  const held = draw();
  assert.deepEqual(held.rows, []);
  assert.equal(held.bar?.props.message, 'Removed Homes');

  (held.bar?.props.onAction as () => void)();
  assert.deepEqual(draw().rows, [{ id: 's1' }]);
  assert.deepEqual(sent, []);
});

test('a saved search leaves the list as its removal is sent, and is back if the server says no', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const key = ['saved-searches', 'u1'];
  const list = [{ id: 's1' }, { id: 's2' }];
  client.setQueryData(key, list);
  let refuse = (_error: Error) => {};
  const { useSavedSearchActions } = load<{
    useSavedSearchActions: (userId: string) => { remove: { mutate: (id: string) => Promise<unknown> } };
  }>('./useSavedSearches.ts', {
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useMutation: (options: MutationObserverOptions<unknown, Error, string>) => ({
        mutate: (id: string) => new MutationObserver(client, options).mutate(id),
      }),
    },
    './savedSearches.client': {
      deleteSavedSearch: () => new Promise((_done, reject) => void (refuse = reject)),
    },
  });

  const sent = useSavedSearchActions('u1').remove.mutate('s1');
  await new Promise((done) => setTimeout(done));
  assert.deepEqual(client.getQueryData(key), [{ id: 's2' }]);

  refuse(new Error('Try later.'));
  await assert.rejects(sent);
  assert.deepEqual(client.getQueryData(key), list);
  client.clear();
});

test('the switch on Saved counts the searches shown, without one that can still be taken back', () => {
  const { react, again } = hooks();
  const { default: Saved } = load<{ default: () => Drawn }>('../../app/(properties)/(saved)/saved.tsx', {
    ...phone,
    react,
    'expo-router': { Stack: { Screen: 'Screen' }, useLocalSearchParams: () => ({ show: 'searches' }) },
    '@/features/estate/SavedSearches': { SavedSearches: 'SavedSearches' },
    '@/features/estate/listingPage': { savedRows: () => [] },
    '@/features/estate/useSavedSearches': {
      useSavedSearches: () => ({ data: [{ id: 's1' }, { id: 's2' }] }),
    },
    '@/features/ui/Segmented': { Segmented: 'Segmented' },
    '@/features/ui/ScreenHeader': { ScreenHeader: 'ScreenHeader' },
    '@/lib/sessionContext': {
      useSession: () => ({ user: { id: 'u1' }, isRestoring: false, uncheckedReason: null }),
    },
  });
  const draw = () => {
    again();
    const drawn = all(Saved());
    const options = drawn.find((each) => each.type === 'Segmented')?.props.options as { label: string }[];
    return { label: options[1]?.label, list: drawn.find((each) => each.type === 'SavedSearches') };
  };

  const first = draw();
  assert.equal(first.label, 'Searches 2');
  (first.list?.props.onHold as (search: object | null) => void)({ id: 's1' });
  assert.equal(draw().label, 'Searches 1');
});

test('a new requirement opens with what was typed before, and forgets it once it is sent', async () => {
  const typed = {
    ...requirementForm.EMPTY_REQUIREMENT_DRAFT,
    intent: 'buy',
    propertyTypes: ['apartment'],
    city: 'Hubballi',
  };
  const phoneDid: string[] = [];
  const { react, again } = hooks();
  const { default: Screen } = load<{ default: () => Drawn | null }>('../../app/requirements/form.tsx', {
    ...phone,
    react: { ...react, useCallback: (fn: unknown) => fn, useEffect: (run: () => void) => void run() },
    'expo-router': { useLocalSearchParams: () => ({}) },
    '@/features/account/useAccountBlock': { useAccountBlock: () => null },
    '@/features/requirements/requirementForm': requirementForm,
    '@/features/requirements/requirementState': { canOpenAnother: () => true },
    '@/features/requirements/requirementDraft': {
      requirementDraft: {
        read: async () => typed,
        save: async (userId: string) => void phoneDid.push(`save ${userId}`),
        clear: async () => void phoneDid.push('clear'),
      },
    },
    '@/features/requirements/useRequirements': {
      useMyRequirements: () => ({ data: [] }),
      usePostRequirement: () => ({ mutateAsync: async () => ({ id: 'r1' }) }),
      useUpdateRequirement: () => ({}),
    },
    '@/features/requirements/PostedPanel': { PostedPanel: 'PostedPanel' },
    '@/features/requirements/RequirementFormView': { RequirementFormView: 'Form' },
    '@/features/requirements/useStartCity': { useStartCity: () => 'Dharwad' },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
  });
  const draw = () => {
    again();
    return Screen();
  };

  assert.equal(draw(), null);
  await new Promise((done) => setTimeout(done));
  const form = draw()?.props as {
    initial: object;
    onChange: (draft: object) => void;
    onSubmit: (draft: object) => Promise<void>;
  };
  assert.deepEqual(form.initial, typed);
  form.onChange(typed);
  await form.onSubmit(typed);
  assert.deepEqual(phoneDid, ['save u1', 'clear']);

  const posted = draw();
  assert.equal(posted?.type, 'PostedPanel');
  (posted?.props.onAnother as () => void)();
  assert.equal((draw()?.props.initial as { city: string }).city, 'Dharwad');
});

/** The requirement form's page: what the phone was asked to do, and the form as drawn. */
async function requirementPage(params: object, save = async () => {}, { city = 'Hubballi', startCity = () => 'Dharwad' as string | undefined } = {}) {
  const did: string[] = [];
  const typed = { ...requirementForm.EMPTY_REQUIREMENT_DRAFT, intent: 'buy', city };
  const { react, again } = hooks();
  const { default: Screen } = load<{ default: () => Drawn }>('../../app/requirements/form.tsx', {
    ...phone,
    'react-native': {
      ...phone['react-native'],
      AccessibilityInfo: { announceForAccessibility: () => {} },
    },
    react: { ...react, useCallback: (fn: unknown) => fn, useEffect: (run: () => void) => void run() },
    'expo-router': { useLocalSearchParams: () => params },
    '@/features/account/useAccountBlock': { useAccountBlock: () => null },
    '@/features/requirements/requirementForm': { ...requirementForm, fromRequirement: () => typed },
    '@/features/requirements/requirementState': { canOpenAnother: () => true },
    '@/features/requirements/requirementDraft': {
      requirementDraft: { read: async () => typed, save, clear: async () => void did.push('clear') },
    },
    '@/features/requirements/useRequirements': {
      useMyRequirements: () => ({ data: [{ id: 'r1', status: 'open' }] }),
      usePostRequirement: () => ({}),
      useUpdateRequirement: () => ({}),
    },
    '@/features/requirements/RequirementFormView': { RequirementFormView: 'Form' },
    '@/features/requirements/RequirementsPage': { RequirementsPage: 'Page', FORM_TITLE: 'What do you want?' },
    '@/features/requirements/useStartCity': { useStartCity: startCity },
    '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
  });
  const draw = () => {
    again();
    return Screen()?.props as {
      key: string;
      title: string;
      leading?: string;
      initial: { city: string };
      blank: { city: string };
      isKept: boolean;
      onChange?: (draft: object) => void;
      onClear?: () => void;
    };
  };
  const settle = () => new Promise((done) => setTimeout(done));
  draw();
  await settle();
  return { draw, settle, did, typed };
}

test('leaving a new requirement asks nothing while the phone keeps it, and a posted one still asks', async () => {
  const fresh = await requirementPage({});
  fresh.draw().onChange?.(fresh.typed);
  await fresh.settle();
  assert.equal(fresh.draw().isKept, true);

  const refusing = await requirementPage({}, () => Promise.reject(new Error('Full.')));
  refusing.draw().onChange?.(refusing.typed);
  await refusing.settle();
  assert.equal(refusing.draw().isKept, false);

  const posted = (await requirementPage({ id: 'r1' })).draw();
  assert.equal(posted.isKept, false);
  assert.equal(posted.onChange, undefined);
  assert.equal(posted.onClear, undefined);
});

test('clearing a new requirement empties the form and what the phone kept', async () => {
  const { draw, did } = await requirementPage({});
  const before = draw();
  assert.equal(before.initial.city, 'Hubballi');
  before.onClear?.();
  const after = draw();
  assert.equal(after.initial.city, 'Dharwad');
  assert.notEqual(after.key, before.key);
  assert.deepEqual(did, ['clear']);
});

test('a requirement waiting for the account’s city shows a way out, then opens with that city once', async () => {
  let found: string | undefined;
  const { draw } = await requirementPage({}, undefined, { city: '', startCity: () => found });
  const waiting = draw();
  assert.equal(waiting?.leading, 'close');
  assert.equal(waiting.initial, undefined);

  found = 'Dharwad';
  draw();
  const form = draw();
  // What the phone kept had no city: it gets this one too, and the blank form has it, so it is not "typed".
  assert.equal(form.initial.city, 'Dharwad');
  assert.equal(form.blank.city, 'Dharwad');
  found = 'Hubballi';
  assert.equal(draw().blank.city, 'Dharwad');
});

test('the requirement form asks before it leaves only for what would be lost, and before it clears', () => {
  const blank = requirementForm.EMPTY_REQUIREMENT_DRAFT;
  const typed = { ...blank, city: 'Hubballi' };
  const form = (props: object) => {
    const guards: { isDirty: boolean; isSaving: boolean }[] = [];
    const alerts: { onPress?: () => void }[][] = [];
    const { RequirementFormView } = load('../requirements/RequirementFormView.tsx', {
      ...phone,
      'react-native': {
        ...phone['react-native'],
        Alert: { alert: (_title: string, _text: string, buttons: []) => void alerts.push(buttons) },
      },
      react: { ...hooks().react, useEffect: () => {} },
      '@/features/account/unsavedChanges': {
        useUnsavedChangesGuard: (state: (typeof guards)[number]) => void guards.push(state),
      },
      '@/features/ui/TextLink': { TextLink: 'TextLink' },
      '@/lib/useKeyboardInset': { useKeyboardCover: () => 0 },
      './requirementForm': requirementForm,
    });
    const drawn = all(RequirementFormView?.({ initial: typed, isSending: false, ...props }));
    const clear = drawn.find((each) => each.type === 'TextLink' && each.props.label === 'Clear the form');
    return { guard: guards[0], clear, alerts };
  };

  const kept = form({ blank, isKept: true, onClear: () => {} });
  assert.equal(kept.guard?.isDirty, false);
  assert.equal(form({ blank, isKept: true, isSending: true }).guard?.isSaving, true);
  assert.equal(form({ blank, isKept: false }).guard?.isDirty, true);
  assert.equal(form({ initial: blank, blank, isKept: true, onClear: () => {} }).clear, undefined);
  assert.equal(form({ saved: {} }).clear, undefined);

  let cleared = 0;
  const { clear, alerts } = form({ blank, isKept: true, onClear: () => void cleared++ });
  (clear?.props.onPress as () => void)();
  assert.equal(cleared, 0);
  alerts[0]?.at(-1)?.onPress?.();
  assert.equal(cleared, 1);
});

test('a sent requirement is in the loaded list at once, before that list loads again', async () => {
  const client = new QueryClient();
  const loaded = ['requirements', 'mine', 'u1'];
  const unread = ['requirements', 'mine', 'u2'];
  const empty = ['requirements', 'mine', 'u3'];
  client.setQueryData(loaded, [{ id: 'r1' }]);
  client.setQueryData(empty, []);
  // On screen, as under the form, with a reload that never answers.
  const stop = new QueryObserver(client, {
    queryKey: loaded,
    queryFn: () => new Promise(() => {}),
    staleTime: Infinity,
  }).subscribe(() => {});
  void client.prefetchQuery({ queryKey: unread, queryFn: () => new Promise(() => {}) });
  const { usePostRequirement } = load<{
    usePostRequirement: () => { mutateAsync: (body: object) => Promise<unknown> };
  }>('../requirements/useRequirements.ts', {
    '@tanstack/react-query': {
      useQueryClient: () => client,
      useMutation: (options: MutationObserverOptions<unknown, Error, object>) => ({
        mutateAsync: (body: object) => new MutationObserver(client, options).mutate(body),
      }),
    },
    './requirements.client': { postRequirement: async () => ({ id: 'r2' }) },
  });
  const { mutateAsync } = usePostRequirement();
  const post = () => {
    const soon = new Promise((done) => setTimeout(done, 50, 'still waiting'));
    return Promise.race([mutateAsync({}), soon]);
  };

  const sent = await post();
  const list = client.getQueryData(loaded);
  const reload = client.getQueryState(loaded)?.fetchStatus;
  // A reload that already had it, landing first, must not make two of it.
  await post();
  const again = client.getQueryData(loaded);
  const first = client.getQueryData(empty);
  const never = client.getQueryData(unread);
  stop();
  client.clear();

  assert.deepEqual(sent, { id: 'r2' });
  assert.deepEqual(list, [{ id: 'r2' }, { id: 'r1' }]);
  assert.equal(reload, 'fetching');
  assert.deepEqual(again, [{ id: 'r2' }, { id: 'r1' }]);
  assert.deepEqual(first, [{ id: 'r2' }]);
  assert.equal(never, undefined);
});

test('a shop shows the category in its address, and signing in comes back to it', () => {
  const params: Record<string, string> = { id: 's1', category: 'steel' };
  const asked: unknown[] = [];
  const seller = {
    id: 's1',
    businessName: 'Sample Traders',
    categories: [
      { slug: 'cement', name: 'Cement' },
      { slug: 'steel', name: 'Steel' },
    ],
  };
  const { default: Shop } = load<{ default: () => Drawn }>('../../app/shop/[id].tsx', {
    ...phone,
    react: hooks().react,
    'expo-router': {
      Stack: { Screen: 'Screen' },
      useLocalSearchParams: () => params,
      router: { setParams: (change: object) => void Object.assign(params, change) },
    },
    '@/features/catalogue/categoryList': { chipCategory: (each: object) => each },
    '@/features/location/locationStore': { useLocation: () => ({ pincode: '580020' }) },
    '@/features/marketplace/EnquireSheet': { EnquireSheet: 'EnquireSheet' },
    '@/features/marketplace/productWords': { shopRows: () => [] },
    '@/features/marketplace/shopState': { shopCategory },
    '@/features/marketplace/useEnquirySheet': { useEnquirySheet: () => ({ sheet: {} }) },
    '@/features/marketplace/useMarketplace': {
      useShopState: () => ({ state: { kind: 'ready', seller, total: 2 } }),
      useSellerShop: (_id: string, _pincode: string, category: string | null) => {
        asked.push(category);
        return {};
      },
    },
    '@/features/trades/providerSearch': { signInReturn },
    '@/features/ui/Chip': { Chip: 'Chip' },
    '@/lib/useBottomInset': { useBottomInset: () => 0 },
  });
  const draw = () => {
    const drawn = all(Shop());
    const list = drawn.find((each) => each.type === 'FlatList')?.props;
    const header = list?.ListHeaderComponent;
    return {
      page: Object.assign({}, ...(list?.contentContainerStyle as object[])) as object,
      chips: all(header).filter((each) => each.type === 'Chip'),
      returnTo: drawn.find((each) => each.type === 'EnquireSheet')?.props.returnTo,
    };
  };

  const first = draw();
  assert.equal(asked.at(-1), 'steel');
  // Android cuts a button's touch box to the list's own margin, and Back reaches into it.
  assert.equal('paddingHorizontal' in first.page, false);
  assert.equal(first.returnTo, '/shop/s1?category=steel');
  assert.deepEqual(first.chips.map((chip) => chip.props.isSelected), [false, false, true]);
  (first.chips[0]?.props.onPress as () => void)();
  assert.equal(draw().returnTo, '/shop/s1');
  assert.equal(asked.at(-1), null);
});

test('finding a pincode by area name says what Show shops waits for', () => {
  const { react, again } = hooks();
  const { PincodeSheet } = load('../marketplace/PincodeSheet.tsx', {
    ...phone,
    'react-native': { ...phone['react-native'], Text: 'Text' },
    react,
    '@tanstack/react-query': { useQuery: () => ({}) },
    '@/features/location/locationStore': {
      useLocation: () => ({ pincode: null, isFromAccount: false }),
    },
    '@/features/location/PlaceSearch': { PlaceSearch: 'PlaceSearch' },
    '@/features/trades/providerSearch': { pincodeWhy: () => '', siteNote: words },
    '@/features/ui/Button': { Button: 'Button' },
    '@/features/ui/Sheet': { Sheet: 'Sheet' },
    '@/features/ui/TextField': { TextField: 'TextField' },
    '@/features/ui/TextLink': { TextLink: 'TextLink' },
    '@/lib/useColors': { useColors: () => ({}) },
  });
  const draw = () => {
    again();
    const drawn = all(PincodeSheet?.({ isVisible: true, onClose: () => {} }));
    const foot = all(drawn.find((each) => each.type === 'Sheet')?.props.footer);
    return {
      drawn,
      said: foot.filter((each) => each.type === 'Text').flatMap((each) => each.props.children),
      button: foot.find((each) => each.type === 'Button')?.props,
    };
  };
  const press = (label: string) =>
    (draw().drawn.find((each) => each.props.label === label)?.props.onPress as () => void)();

  press('Find it by area name');
  const why = 'Pick an area to use Show shops.';
  const waiting = draw();
  assert.deepEqual(waiting.said, [why]);
  assert.equal(waiting.button?.accessibilityHint, why);
  assert.equal(waiting.button?.disabled, true);

  const search = waiting.drawn.find((each) => each.type === 'PlaceSearch');
  (search?.props.onSelect as (place: object) => void)({ key: 'a', pincode: '580020' });
  const picked = draw();
  assert.deepEqual(picked.said, []);
  assert.equal(picked.button?.accessibilityHint, undefined);
  assert.equal(picked.button?.disabled, false);
});

/** The page's deal pills by name, and where the Projects one goes. */
function dealPills(file: string, exported: string, props: object, typed?: string) {
  const went: unknown[] = [];
  const page = load(file, {
    ...phone,
    'expo-router': {
      Stack: { Screen: 'Screen' },
      useLocalSearchParams: () => ({}),
      router: { push: (to: unknown) => went.push(to) },
    },
    '@/features/estate/deals': deals,
    './deals': deals,
    '@/features/home/homeDeals': { HOME_DEALS },
    '@/features/projects/projectSearch': { projectListParams, withWords },
    '@/features/home/useCity': {
      useCity: () => ({ city: { name: 'Dharwad', slug: 'dharwad' }, isReady: true }),
    },
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    '@/features/ui/ScreenHeader': { ScreenHeader: 'ScreenHeader' },
    '@/features/ui/Chip': { Chip: 'Chip' },
    './filterLabels': { filterLabels: () => [] },
    react: { useState: (first: unknown) => [typed ?? first, () => {}] },
  });
  const pills = all(page[exported]?.(props)).filter((each) => each.type === 'Chip');
  (pills.find((pill) => pill.props.label === 'Projects')?.props.onPress as () => void)();
  return { labels: pills.map((pill) => pill.props.label), went };
}

test('the Properties page has Projects, and it opens the list for the city', () => {
  const { labels, went } = dealPills('../../app/(properties)/(home)/discover.tsx', 'default', {});
  assert.deepEqual(labels, ['Buy', 'Rent', 'PG', 'Projects', 'Commercial']);
  assert.deepEqual(went, [{ pathname: '/projects', params: { city: 'Dharwad' } }]);
});

test('Search has Projects, which keeps the place and the words typed, searched or not', () => {
  const props = { purpose: 'sale', filters: { ...EMPTY_FILTERS, city: 'Dharwad', q: 'Old' } };
  const { labels, went } = dealPills('./SearchHeader.tsx', 'SearchHeader', props, 'Vidyagiri');
  assert.deepEqual(labels, ['Filters', 'Buy', 'Rent', 'PG', 'Projects', 'Commercial']);
  assert.deepEqual(went, [
    { pathname: '/projects', params: { q: 'Vidyagiri', city: 'Dharwad' } },
  ]);
});

test('the clock is dark over the pale strip on your own listing, and white once it is closed', () => {
  const { react, again } = hooks();
  const { ListingDetail } = load('./ListingDetail.tsx', {
    ...phone,
    react: { ...react, useEffect: () => {}, useRef: () => ({ current: null }) },
    'react-native-safe-area-context': {
      useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
      SafeAreaInsetsContext: { Provider: 'Provider' },
    },
    '@/lib/theme': {
      ...phone['@/lib/theme'],
      fonts: {},
      textStyles: new Proxy({}, { get: () => ({}) }),
    },
    '@/features/ui/PhotoTop': { PHOTO_LAP: 0 },
    '@/lib/api': { ApiError: Error },
    '@/features/reveals/useContact': { useContact: () => ({}) },
    './stickyAction': { stickyAction: () => ({ kind: 'none' }), listingStanding: words, canOpenContact: () => false },
    './listingDisplay': { listingPhotos: () => [], priceParts: () => ({ amount: '1' }) },
    './listingPage': { floorPlanUrls: () => [] },
    './detail/detailModel': { contactPoster: () => 'owner', ownerCard: () => null },
    './detail/OwnListingCards': { OwnStrip: 'OwnStrip' },
    '@/features/ui/StatusBarCover': {
      useScrolled: () => ({ isScrolled: true, scrolling: {} }),
      StatusBarCover: 'StatusBarCover',
    },
  });
  /** The page as its own function returns it, without drawing its cards. */
  const draw = () => {
    again();
    const parts = (each: unknown): Drawn[] =>
      Array.isArray(each)
        ? each.flatMap(parts)
        : isDrawn(each)
          ? [each, ...parts(each.props.children)]
          : [];
    return parts(ListingDetail?.({ listing: home, own: { status: 'published' }, now: new Date() }));
  };
  const isPale = () => draw().find((each) => each.type === 'StatusBarCover')?.props.isPale;
  assert.equal(isPale(), true);
  const strip = draw().find((each) => each.type === 'OwnStrip');
  (strip?.props.onClose as () => void)();
  assert.equal(isPale(), false);
});

test('two details to add after posting are told apart, on screen and by a screen reader', () => {
  const strength = load('./post/steps/review/StrengthCard.tsx', {
    ...phone,
    '@/features/ui/TextLink': { TextLink: 'TextLink' },
  });
  const tips = ['Say whether it is furnished.', 'Add the security deposit.'];
  const { PostDone } = load('./post/PostDone.tsx', {
    ...phone,
    react: { useEffect: () => {}, useRef: () => ({ current: null }) },
    '@/features/ui/StatusBarCover': { useScrolled: () => ({}), StatusBarCover: 'StatusBarCover' },
    '@/features/ui/TextLink': { TextLink: 'TextLink' },
    './parts': { Block: 'Block', Section: 'Section' },
    './steps/review/StrengthCard': strength,
    '@buybuild/utils/listing-form/post-health': {
      nextActions: () => tips.map((text) => ({ label: 'Add details', text, step: 'details' })),
    },
  });
  const listing = { id: '1', status: 'published', purpose: 'rent' };
  const drawn = all(PostDone?.({ listing, cover: null, health: { percent: 80 }, isVideoFailed: false }));
  const rows = drawn.filter((each) => each.type === strength.TipRow && each.props.title === 'Add details');
  assert.deepEqual(rows.map((row) => row.props.key), tips);
  const spoken = drawn
    .filter((each) => each.type === 'TextLink' && each.props.label === 'Add')
    .map((each) => each.props.accessibilityLabel);
  assert.deepEqual(spoken, tips.map((tip) => `Add: ${tip}`));
});

/** The phone with its text set to a size. */
const phoneAt = (fontScale: number) => ({
  ...phone,
  'react-native': {
    ...phone['react-native'],
    useWindowDimensions: () => ({ width: 412, fontScale }),
    Text: 'Text',
    View: 'View',
    Pressable: 'Pressable',
  },
  '@/lib/theme': { ...phone['@/lib/theme'], stackFromScale: 1.35 },
  '@/lib/useColors': { useColors: () => ({}) },
  '@/features/ui/Button': { Button: 'Button' },
});
/** Every style in use on the way down to a drawing's button, as one object each. */
const directions = (drawn: unknown) =>
  all(drawn)
    .filter((each) => all(each.props.children).some((inner) => inner.type === 'Button'))
    .map((each) => Object.assign({}, ...[each.props.style].flat(3).filter(Boolean)).flexDirection);

test('in the yard, the price and the button go under the name once the text is large', () => {
  const yard = (fontScale: number) => {
    const { YardCard } = load('../catalogue/YardCard.tsx', {
      ...phoneAt(fontScale),
      './shelfLayout': { isEstimate: () => false, shelfPrice: () => ({ price: '1' }) },
      './ShelfCards': { useCardAction: () => ({ label: 'Add to list' }) },
    });
    return YardCard?.({ cards: [{ name: 'Cement', group: { id: 'c' } }], pincode: '580020' });
  };
  const material = (drawn: unknown) => {
    const pressable = all(drawn).find((each) => each.type === 'Pressable');
    const style = pressable?.props.style as (state: object) => unknown;
    return Object.assign({}, ...[style({ pressed: false })].flat(3).filter(Boolean));
  };
  assert.equal(directions(yard(1)).at(-1), 'row');
  // The first larger step most phones offer: beside a price there is no room for a long word.
  assert.equal(directions(yard(1.3)).at(-1), 'column');
  assert.equal(material(yard(1)).flexDirection, 'row');
  assert.equal(directions(yard(1.5)).at(-1), 'column');
  assert.equal(material(yard(1.5)).flexDirection, undefined);
});

test('on Saved, a button goes under its words once the text is large', () => {
  const action = { type: 'Button', props: {} };
  const note = (fontScale: number, props: object) => {
    const { NoteCard } = load('./NoteCard.tsx', phoneAt(fontScale));
    return NoteCard?.({ title: 'Not found the right one?', ...props });
  };
  assert.deepEqual(directions(note(1, { action })), ['row', 'row']);
  assert.deepEqual(directions(note(1.3, { action })), ['row', 'row']);
  assert.deepEqual(directions(note(1.5, { action })), ['row', 'column']);

  const gone = (fontScale: number) => {
    const list = all(savedTab(false, undefined, null, phoneAt(fontScale))().rows);
    return directions(list).at(-1);
  };
  assert.equal(gone(1), 'row');
  assert.equal(gone(1.5), 'column');
});

test('on a project with no photo, larger text moves its words up, clear of the stage', () => {
  const emptyTop = (fontScale: number) => {
    const { ProjectCardView } = load('../projects/ProjectCardView.tsx', {
      ...phoneAt(fontScale),
      './projectWords': { projectWords: () => ({ stage: 'Ready to move' }) },
    });
    const photo = all(ProjectCardView?.({ project: { coverImageUrl: null } }));
    return photo.find((each) => each.type === 'Photo')?.props.emptyTop;
  };
  assert.equal(emptyTop(1), undefined);
  assert.equal(emptyTop(2), 16);
});

test('a shelf card adds to your list, and one standing for several sizes asks which first', () => {
  const action = (moreOptions: number, { canAsk = true, isOrdering = false } = {}) => {
    const { useCardAction: actionOf } = load<{ useCardAction: (props: object) => { label: string } | undefined }>('../catalogue/ShelfCards.tsx', {
      '@/features/marketplace/enquiry': { canEnquire: () => canAsk },
      '@/features/marketplace/materialsOrdering': { MATERIALS_ORDERING: isOrdering },
      '@/features/marketplace/useMaterialList': { useListButton: () => (code: string) => ({ label: `Add ${code}` }) },
    });
    return actionOf({ card: { name: 'Cement', moreOptions, group: { product: { skuCode: 'A' }, sellerCount: 1 } }, pincode: '580020' });
  };
  assert.equal(action(0)?.label, 'Add A');
  assert.equal(action(2)?.label, 'Choose a size');
  assert.equal(action(0, { canAsk: false }), undefined);
  assert.equal(action(0, { isOrdering: true }), undefined);
});

test('a product added from a shop page remembers that shop', () => {
  const asked: unknown[][] = [];
  const { ShopProductRow } = load('../marketplace/ShopProducts.tsx', {
    ...phone,
    './materialsOrdering': { MATERIALS_ORDERING: false },
    './productWords': { priceWords: () => ({}) },
    './useMaterialList': { useListButton: () => (...given: unknown[]) => void asked.push(given) },
  });
  ShopProductRow?.({ row: [{ skuCode: 'A', name: 'Cement' }], isWide: true, sellerId: 's1' });
  assert.deepEqual(asked, [['A', 'Cement', 's1']]);
});

test('Home’s big card stays one column at large text, so Visit cannot move off it', () => {
  const card = (fontScale: number) => {
    const { FeaturedHome } = load('../home/FeaturedHome.tsx', {
      ...phoneAt(fontScale),
      './homeListings': { homeWords: () => ({ price: '1', featured: '3 BHK' }) },
      '@/features/estate/listingDisplay': { postedBy: () => 'Posted by owner' },
      '@/lib/images': { imageUri: () => null },
      'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    });
    // The card stands inside the arch at normal size, and below it at large.
    const styles = all(FeaturedHome?.({ listing: { listingCode: 'BB-1' } }))
      .map((each) => Object.assign({}, ...[each.props.style].flat(3).filter(Boolean)));
    return styles.find((style) => style.flexWrap);
  };
  assert.equal(card(1).flexDirection, 'row');
  assert.equal(card(1).flexWrap, 'wrap');
  assert.equal(card(2).flexDirection, 'column');
  // A column that may wrap starts a second column beside the first.
  assert.equal(card(2).flexWrap, 'nowrap');
});

test('a refused message says why above Send, and in the sheet where large text would push Send out', () => {
  const why = 'You have already sent an enquiry';
  const sheet = (fontScale: number, problem = why) => {
    const { EnquirySheet } = load('../reveals/EnquirySheet.tsx', {
      ...phoneAt(fontScale),
      react: { useCallback: (run: unknown) => run, useEffect: () => {}, useState: () => [] },
      '@/features/account/useAccountBlock': { useAccountBlock: () => null },
      '@/features/account/layoutRules': layoutRules,
      '@/features/ui/Sheet': { Sheet: 'Sheet', ShowInSheet: 'ShowInSheet' },
      '@/lib/theme': { radius: {}, scale: 1, textStyles: { bodySmall: {}, note: {} } },
      '@/features/projects/projectEnquiry': { ENQUIRY_MAX: 1000, enquiryCount: () => '0' },
    });
    const enquiry = { isOpen: true, isSent: false, isSignedIn: true, problem, message: '' };
    return EnquirySheet?.({ enquiry }) as Drawn;
  };
  const says = (drawn: unknown) => all(drawn).some((each) => [each.props.children].flat().includes(why));

  const pinned = sheet(1);
  const footer = all(pinned.props.footer);
  assert.ok(says(pinned.props.footer));
  assert.ok(!says(pinned.props.children));
  assert.equal(footer.findIndex((each) => each.type === 'Button') > footer.findIndex((each) => each.props.accessibilityRole === 'alert'), true);

  const large = sheet(2);
  assert.ok(!says(large.props.footer));
  const shown = all(large.props.children).find((each) => each.type === 'ShowInSheet');
  assert.ok(says(shown));
  // `ShowInSheet` scrolls once, when first drawn: another reason has to be drawn afresh to be scrolled to.
  const other = all(sheet(2, 'Write at least 10 characters').props.children).find((each) => each.type === 'ShowInSheet');
  assert.notEqual(other?.props.key, shown?.props.key);
});

test('Try again on the contact sheet clears the last refusal, and reveals nothing by itself', () => {
  const tried = (isError: boolean) => {
    const calls: string[] = [];
    const { useContact: readContact } = load<{ useContact: (type: string, code: string) => { retry: () => void } }>('../reveals/useContact.ts', {
      react: { useEffect: () => {}, useState: (first: unknown) => [first, () => {}] },
      'expo-router': { usePathname: () => '/' },
      '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' }, uncheckedReason: null }) },
      './contactState': { contactState: () => ({ kind: 'unavailable' }) },
      './useReveals': {
        useContactReveals: () => ({ refetch: () => (calls.push('refetch'), Promise.resolve()) }),
        useRevealContact: () => ({
          isError,
          reset: () => calls.push('reset'),
          mutate: () => calls.push('reveal'),
        }),
      },
    });
    readContact('listing', 'BB-1').retry();
    return calls;
  };
  assert.deepEqual(tried(true), ['reset', 'refetch']);
  // A reveal still on its way, or a number already given, is left alone.
  assert.deepEqual(tried(false), ['refetch']);
});

test('the photos offer no contact while the check for your own home has failed', () => {
  const canContact = (check: object) => {
    const { useCanContact: readCanContact } = load<{ useCanContact: (listing: object) => boolean }>('./detail/MediaFoot.tsx', {
      '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
      '../useListings': { useMyListings: () => check },
      '../listingPage': listingPage,
    });
    return readCanContact({ listingCode: 'BB-1', isAvailable: true });
  };
  assert.equal(canContact({ data: [], errorUpdateCount: 0 }), true);
  // Still on its way for the first time: offered, as before.
  assert.equal(canContact({ data: undefined, errorUpdateCount: 0 }), true);
  // Failed, and still unknown while it is tried again.
  assert.equal(canContact({ data: undefined, errorUpdateCount: 1 }), false);
  // A later reload that fails keeps what was already known.
  assert.equal(canContact({ data: [], errorUpdateCount: 1 }), true);
});

test('Try again on a home that did not load also checks whether it is yours', () => {
  const tried = (user: object | null) => {
    const calls: string[] = [];
    const ask = (name: string) => () => void calls.push(name);
    const { default: Page } = load('../../app/properties/[code].tsx', {
      ...phone,
      react: { useEffect: () => {} },
      '@/lib/sessionContext': { useSession: () => ({ user }) },
      '@/lib/api': { ApiError: Error },
      '@/lib/useBottomInset': { useBottomInset: () => 0 },
      'expo-router': { useLocalSearchParams: () => ({ code: 'BB-1' }), Stack: { Screen: 'Screen' } },
      '@/features/estate/listingPage': listingPage,
      '@/features/estate/useListings': {
        useListing: () => ({ isPending: false, error: new Error('offline'), refetch: ask('home') }),
        useMyListings: () => ({ errorUpdateCount: 1, refetch: ask('mine') }),
        useUnavailableListing: () => ({}),
      },
      '@/features/ui/ScreenState': { ScreenState: 'ScreenState' },
    });
    const state = all(Page?.()).find((each) => each.type === 'ScreenState');
    (state?.props.action as { onPress: () => void }).onPress();
    return calls;
  };
  assert.deepEqual(tried({ id: 'u1' }), ['home', 'mine']);
  // Signed out there is nothing of theirs to ask for.
  assert.deepEqual(tried(null), ['home']);
});

test('Filters counts the words in the box after a pause, and shows no count for older words', () => {
  const draw = (typed: string, settled: string, preview: object = { data: { total: 16 }, isFetching: false }) => {
    const asked: string[] = [];
    const { FilterSheet } = load('./FilterSheet.tsx', {
      ...phone,
      react: { useState: (first: unknown) => [typeof first === 'string' ? typed : first, () => {}] },
      '@/features/home/useCitySearch': { useDebounced: () => settled },
      '@/lib/useKeyboardInset': { useKeyboardCover: () => 0 },
      '@/lib/theme': { pageEdge: 16, radius: {}, textStyles: {} },
      '@/features/ui/StickyAction': { StickyAction: 'StickyAction' },
      './searchFilters': searchFilters,
      './deals': deals,
      './filterChoices': filterChoices,
      './searchResults': { BUDGET_WORDS: {}, countWords: (_: string, total: number) => `${total} homes` },
      './useListings': {
        useListings: (_: string, filters: { q: string }) => {
          asked.push(filters.q);
          return preview;
        },
      },
    });
    const applied: { q: string }[] = [];
    const props = { isVisible: true, purpose: 'sale', filters: EMPTY_FILTERS, onClose: () => {} };
    const drawn = all(FilterSheet?.({ ...props, onApply: (next: { q: string }) => applied.push(next) }));
    const foot = drawn.find((each) => each.type === 'StickyAction')!;
    const show = all(foot.props.children)[0]!;
    (show.props.onPress as () => void)();
    return { asked, count: foot.props.price, applied: applied[0]?.q, isBusy: show.props.isLoading };
  };
  assert.deepEqual(draw('Vidya', 'Vidya'), { asked: ['Vidya'], count: '16 homes', applied: 'Vidya', isBusy: false });
  // Not settled yet: one request for the words last settled, and their count is not shown.
  assert.deepEqual(draw('Vidyagiri ', 'Vid'), { asked: ['Vid'], count: undefined, applied: 'Vidyagiri', isBusy: false });
  // The search's own words, set while the sheet was closed, are counted at once.
  assert.deepEqual(draw('', 'Vid'), { asked: [''], count: '16 homes', applied: '', isBusy: false });
  // Words just typed can be searched before their count comes, as they always could.
  const waiting = { data: undefined, isFetching: true };
  assert.equal(draw('Vidya', 'Vidya', waiting).isBusy, false);
  assert.equal(draw('', '', waiting).isBusy, true);
});

test('trying the check for your own home again keeps contact shut, and counts the visit once', async () => {
  let answer: () => Promise<object[]> = () => Promise.reject(new Error('offline'));
  const check = new QueryObserver(new QueryClient(), {
    queryKey: ['my-listings', 'u1'],
    queryFn: () => answer(),
    retry: false,
  });
  const stop = check.subscribe(() => {});
  const counted: string[] = [];
  let last: unknown[] = [];
  /** Draws the page, running its effect as React would: only when what it watches changed. */
  const draw = () => {
    const { default: Page } = load('../../app/properties/[code].tsx', {
      ...phone,
      react: {
        useEffect: (run: () => void, watched: unknown[]) => {
          if (watched.some((each, index) => each !== last[index])) run();
          last = watched;
        },
      },
      '@/lib/sessionContext': { useSession: () => ({ user: { id: 'u1' } }) },
      '@/lib/api': { ApiError: Error },
      '@/lib/useBottomInset': { useBottomInset: () => 0 },
      'expo-router': { useLocalSearchParams: () => ({ code: 'BB-1' }), Stack: { Screen: 'Screen' } },
      '@/features/estate/listingPage': listingPage,
      '@/features/estate/estate.client': { recordListingView: (code: string) => void counted.push(code) },
      '@/features/estate/ListingDetail': { ListingDetail: 'ListingDetail' },
      '@/features/estate/useListings': {
        useListing: () => ({ data: { listingCode: 'BB-1', isAvailable: true } }),
        useMyListings: () => check.getCurrentResult(),
        useUnavailableListing: () => ({}),
      },
    });
    return all(Page?.()).find((each) => each.type === 'ListingDetail')?.props.ownerCheck as
      | { isRetrying: boolean; retry: () => void }
      | undefined;
  };
  const settle = () => new Promise((done) => setTimeout(done, 5));

  await settle();
  const failed = draw();
  assert.equal(failed?.isRetrying, false);

  let arrive: (mine: object[]) => void = () => {};
  answer = () => new Promise((done) => void (arrive = done));
  failed?.retry();
  await settle();
  assert.equal(draw()?.isRetrying, true);

  arrive([]);
  await settle();
  assert.equal(draw(), undefined);
  assert.deepEqual(counted, ['BB-1']);
  stop();
});
