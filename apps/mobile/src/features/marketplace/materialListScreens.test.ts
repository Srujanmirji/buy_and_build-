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
import * as barMetrics from '../navigation/barMetrics.ts';
import * as enquiry from './enquiry.ts';
import * as materialList from './materialList.ts';
import * as productWords from './productWords.ts';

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

interface Drawn {
  type: unknown;
  props: Record<string, unknown>;
}

/** Every element of a drawing, with the file's own parts drawn too. */
function all(each: unknown): Drawn[] {
  if (Array.isArray(each)) return each.flatMap(all);
  if (typeof each !== 'object' || each === null || !('props' in each)) return [];
  const drawn = each as Drawn;
  const own = typeof drawn.type === 'function' ? all(drawn.type(drawn.props)) : [];
  const { children, footer, right, refreshControl } = drawn.props;
  return [drawn, ...own, ...all([children, footer, right, refreshControl])];
}

const of = (drawn: Drawn[], type: string) =>
  drawn.filter((each) => each.type === type).map((each) => each.props);
const said = (drawn: Drawn[]) =>
  of(drawn, 'Text').map((props) => [props.children].flat(3).join(''));

/** Each imported part by its own name, so that a drawing can be searched for it. */
const parts = (...names: string[]) => Object.fromEntries(names.map((name) => [name, name]));

const STYLES = { StyleSheet: { create: (styles: object) => styles } };

/** React, for a screen drawn more than once: state is kept between drawings. */
function hooks() {
  const slots: unknown[] = [];
  let slot = 0;
  return {
    again: () => void (slot = 0),
    react: {
      useCallback: <T>(run: T): T => run,
      useState: (initial: unknown) => {
        const mine = slot++;
        if (!(mine in slots)) slots[mine] = initial;
        const set = (value: unknown) =>
          void (slots[mine] = typeof value === 'function' ? value(slots[mine]) : value);
        return [slots[mine], set];
      },
    },
  };
}

const SHOPS = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({
  id,
  name: `${id.toUpperCase()} Traders`,
  sells: 1,
  inStock: 1,
}));

function askShops(given: {
  picked: string[];
  isGuest?: boolean;
  unsold?: string[];
  fontScale?: number;
  sendError?: Error;
}) {
  const spoken: string[] = [];
  const held: object[] = [];
  const pushed: string[] = [];
  const sent: object[] = [];
  const ticked: string[][] = [];
  const { react } = hooks();
  const { AskShopsSheet } = load<{ AskShopsSheet: (props: object) => Drawn }>(
    './AskShopsSheet.tsx',
    {
      react,
      'react-native': {
        ...STYLES,
        View: 'View',
        Text: 'Text',
        useWindowDimensions: () => ({ fontScale: given.fontScale ?? 1 }),
      },
      'expo-router': { router: { push: (href: string) => pushed.push(href) } },
      '@/features/account/useAccountBlock': { useAccountBlock: () => null },
      '@/features/ui/Button': parts('Button'),
      '@/features/ui/CheckboxRow': parts('CheckboxRow'),
      '@/features/ui/Sheet': parts('Sheet'),
      '@/features/ui/TextField': parts('TextField'),
      '@/lib/sessionContext': {
        useSession: () => ({ user: given.isGuest ? null : { id: 'u1' }, signOutCount: 0 }),
      },
      '@/lib/theme': { radius: {}, textStyles: {}, stackFromScale: 1.35 },
      '@/lib/useAnnounce': { useAnnounce: (words: string) => void (words && spoken.push(words)) },
      '@/lib/useColors': { useColors: () => ({}) },
      './enquiry': enquiry,
      './EnquireSheet': parts('Problem'),
      './enquiryHold': { holdEnquiry: (form: object) => void held.push(form) },
      './materialList': materialList,
      './useMarketplace': {
        useSendEnquiryList: () => ({ mutate: (request: object) => void sent.push(request), error: given.sendError }),
      },
    },
  );
  const drawn = all(
    AskShopsSheet({
      place: '/material-list',
      pincode: '580020',
      items: [['A', 2]],
      products: [{ skuCode: 'A', name: 'UltraTech PPC' }],
      shops: SHOPS,
      picked: given.picked,
      onPick: (next: string[]) => void ticked.push(next),
      unsold: given.unsold ?? [],
      message: 'By Friday',
      onMessage: () => {},
      isLoading: false,
      onClose: () => {},
    }),
  );
  const send = () => (of(drawn, 'Button')[0]?.onPress as () => void)();
  return { drawn, spoken, held, pushed, sent, ticked, send };
}

test('at five ticked the other shops cannot be ticked, and that is said aloud', () => {
  const full = askShops({ picked: ['a', 'b', 'c', 'd', 'e'] });
  assert.deepEqual(
    of(full.drawn, 'CheckboxRow').map((row) => row.isDisabled),
    [false, false, false, false, false, true],
  );
  assert.deepEqual(full.spoken, ['5 picked. Untick one to pick another.']);
  assert.deepEqual(askShops({ picked: ['a'] }).spoken, []);
});

test('what nobody ticked sells is said aloud on both phones', () => {
  const { drawn, spoken } = askShops({ picked: ['a'], unsold: ['River sand'] });
  const words = 'Nobody you picked sells River sand. It stays on your list.';
  assert.deepEqual(spoken, [words]);
  const line = of(drawn, 'Text').find((props) => [props.children].flat(3).join('') === words);
  assert.equal(line?.accessibilityLiveRegion, 'polite');
});

test('the line above Send names the ticked shops, and only they are sent to', () => {
  const { drawn, send, sent } = askShops({ picked: ['a', 'c'] });
  assert.ok(said(drawn).includes('Your name and phone number go to A Traders and C Traders.'));
  send();
  assert.deepEqual(sent, [
    {
      pincode: '580020',
      sellerIds: ['a', 'c'],
      items: [{ skuCode: 'A', quantity: 2 }],
      message: 'By Friday',
    },
  ]);
});

test('who gets the number stays in sight above Send, and scrolls only when the words are large', () => {
  const words = 'Your name and phone number go to A Traders.';
  const pinned = (fontScale: number) => {
    const { drawn } = askShops({ picked: ['a'], fontScale });
    assert.equal(said(drawn).filter((line) => line === words).length, 1);
    return said(all(of(drawn, 'Sheet')[0]?.footer)).includes(words);
  };
  assert.equal(pinned(1), true);
  assert.equal(pinned(2), false);
});

test('a send that failed says so above Send, where the keyboard cannot cover it', () => {
  const { drawn } = askShops({ picked: ['a'], sendError: new Error('offline') });
  const words = materialList.sendProblem(new Error('offline'));
  const [sheet] = of(drawn, 'Sheet');
  assert.deepEqual(of(all(sheet?.footer), 'Problem').map((each) => each.words), [words]);
  assert.equal(of(drawn, 'Problem').length, 1);
});

test('a guest’s ticks and note are kept for after sign-in, and nothing is sent', () => {
  const { send, sent, held, pushed } = askShops({ picked: ['b'], isGuest: true });
  send();
  assert.deepEqual(sent, []);
  assert.deepEqual(held, [
    {
      place: '/material-list',
      target: {},
      chosen: ['b'],
      quantityText: '',
      message: 'By Friday',
      signOutCount: 0,
    },
  ]);
  assert.deepEqual(pushed, ['/auth?next=%2Fmaterial-list']);
});

const offer = (skuCode: string, shop: string) => ({
  skuCode,
  name: skuCode,
  unit: 'bag',
  category: 'cement',
  imageUrl: null,
  priceRange: null,
  sellerId: shop,
  sellerName: `${shop} Traders`,
  inStock: true,
});

/** "Your list" with the sheet open. */
function listPage(me: string | null = 'u1') {
  const rows = ['A', 'B', 'C'].flatMap((code) => [offer(code, 'a'), offer(code, 'b')]);
  const empty = materialList.EMPTY_LIST;
  let list = materialList.addItem(me ? materialList.claimList(empty, me) : empty, 'A', 'a');
  list = materialList.addItem(list, 'B', 'b');
  const asked: string[] = [];
  let leave = () => {};
  const { react, again } = hooks();
  const { MaterialListPage } = load<{ MaterialListPage: () => Drawn }>('./MaterialListPage.tsx', {
    react,
    'expo-router': {
      Stack: { Screen: 'Screen' },
      router: {},
      useFocusEffect: (shown: () => () => void) => void (leave = shown()),
    },
    'react-native': { ...STYLES, View: 'View', Text: 'Text', ScrollView: 'ScrollView' },
    'react-native-safe-area-context': {
      useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0 }),
    },
    '@/features/catalogue/useCatalogue': {
      useListedProducts: () => ({
        data: rows,
        error: null,
        refetch: async () => void asked.push('offers'),
      }),
    },
    '@/features/location/locationStore': { useLocation: () => ({ pincode: '580020' }) },
    '@/features/navigation/barMetrics': barMetrics,
    '@/features/navigation/tabBarSpace': { PAGE_END: 0, useTabBarSpace: () => 0 },
    '@/features/ui/Button': parts('Button'),
    '@/features/ui/PullToRefresh': parts('PullToRefresh'),
    '@/features/ui/UndoBar': parts('UndoBar'),
    '@/lib/sessionContext': { useSession: () => ({ signOutCount: 0 }) },
    '@/lib/theme': { pageEdge: 16, textStyles: {} },
    '@/lib/useColors': { useColors: () => ({}) },
    '@/lib/useKeyboardInset': { useKeyboardInset: () => 0 },
    './AskShopsSheet': parts('AskShopsSheet'),
    './enquiry': enquiry,
    './materialList': materialList,
    './useEnquirySheet': {
      useEnquirySheet: () => ({ enquire: () => {}, sheet: { target: {}, onClose: () => {} } }),
    },
    './useMaterialList': {
      useMaterialList: () => ({ list, isRead: true }),
      materialListStore: {
        change: async (edit: (current: typeof list) => typeof list) => void (list = edit(list)),
      },
    },
  });
  const draw = () => {
    // Twice, as React draws again after state set while drawing.
    const once = () => {
      again();
      const page = MaterialListPage();
      return all((page.type as () => Drawn)());
    };
    once();
    return once();
  };
  const sheet = () => of(draw(), 'AskShopsSheet')[0] as Record<string, unknown>;
  const change = (edit: (current: typeof list) => typeof list) => void (list = edit(list));
  return { draw, sheet, change, asked, leave: () => leave() };
}

test('an unticked shop stays unticked when more is added from another shop’s page', () => {
  const { sheet, change } = listPage();
  assert.deepEqual(sheet().picked, ['a', 'b']);
  (sheet().onPick as (next: string[]) => void)(['a']);
  change((list) => materialList.addItem(list, 'C', 'a'));
  assert.deepEqual(sheet().picked, ['a']);
});

test('a cleared list forgets its ticks, and Undo brings them back', () => {
  const { draw, sheet, change } = listPage();
  (sheet().onPick as (next: string[]) => void)(['a']);
  (of(draw(), 'Button').find((button) => button.label === 'Clear')?.onPress as () => void)();
  change((list) => materialList.addItem(list, 'C'));
  assert.deepEqual(sheet().picked, ['a', 'b']);
  (of(draw(), 'UndoBar')[0]?.onAction as () => void)();
  assert.deepEqual(sheet().picked, ['a']);
});

test('the next person to sign in finds none of the ticks, note or Undo', () => {
  const { draw, sheet, change } = listPage();
  (sheet().onPick as (next: string[]) => void)(['a']);
  (sheet().onMessage as (text: string) => void)('By Friday');
  (of(draw(), 'Button').find((button) => button.label === 'Clear')?.onPress as () => void)();
  assert.equal(of(draw(), 'UndoBar').length, 1);

  change((list) => materialList.addItem(materialList.claimList(list, 'u2'), 'C'));
  assert.equal(of(draw(), 'UndoBar').length, 0);
  assert.deepEqual(sheet().picked, ['a', 'b']);
  assert.equal(sheet().message, '');
});

test('Undo goes when the page is left', () => {
  const { draw, leave } = listPage();
  (of(draw(), 'Button').find((button) => button.label === 'Clear')?.onPress as () => void)();
  assert.equal(of(draw(), 'UndoBar').length, 1);
  leave();
  assert.equal(of(draw(), 'UndoBar').length, 0);
});

test('your list can be pulled to ask for prices and shops again', async () => {
  const { draw, asked } = listPage();
  const [scroller] = of(draw(), 'ScrollView');
  const pull = (scroller?.refreshControl as Drawn).props.onRefresh as () => Promise<unknown>;
  await pull();
  assert.deepEqual(asked, ['offers']);
});

test('what a guest ticked and typed is theirs once signed in, and nobody else’s after', () => {
  const { draw, sheet, change } = listPage(null);
  (sheet().onPick as (next: string[]) => void)(['a']);
  (sheet().onMessage as (text: string) => void)('By Friday');
  change((list) => materialList.claimList(list, 'u1'));
  draw();
  assert.deepEqual(sheet().picked, ['a']);
  assert.equal(sheet().message, 'By Friday');

  change((list) => materialList.addItem(materialList.claimList(list, 'u2'), 'C'));
  assert.deepEqual(sheet().picked, ['a', 'b']);
  assert.equal(sheet().message, '');
});

test('a quantity at the limit says what the limit is', () => {
  const { ListItemCard } = load<{ ListItemCard: (props: object) => Drawn }>('./ListItemCard.tsx', {
    react: { useState: (initial: unknown) => [initial, () => {}] },
    'react-native': {
      ...STYLES,
      View: 'View',
      Text: 'Text',
      TextInput: 'TextInput',
      useWindowDimensions: () => ({ fontScale: 1 }),
    },
    '@/lib/theme': { radius: {}, textStyles: {}, minTouch: 44 },
    '@/lib/useColors': { useColors: () => ({}) },
    './enquiry': enquiry,
    './productWords': productWords,
  });
  const lines = (quantity: number) =>
    said(
      all(
        ListItemCard({
          product: { name: 'UltraTech PPC', unit: 'bag', quantity, shopCount: 0 },
          pincode: null,
        }),
      ),
    );
  assert.ok(lines(enquiry.MAX_QUANTITY).includes('Up to 10,00,000'));
  assert.ok(!lines(enquiry.MAX_QUANTITY - 1).includes('Up to 10,00,000'));
});

/** One of the marketplace's rows drawn at a text size, its styles kept so that they can be read. */
function drawnRow(file: string, name: string, fontScale: number, props: object): Drawn[] {
  const { react } = hooks();
  const loaded = load<Record<string, (given: object) => Drawn>>(file, {
    react,
    'react-native': {
      ...STYLES,
      View: 'View',
      Text: 'Text',
      TextInput: 'TextInput',
      Pressable: 'Pressable',
      useWindowDimensions: () => ({ fontScale }),
    },
    'expo-router': { router: {} },
    '@/features/ui/OverlapCard': parts('OverlapCard'),
    '@/features/ui/TextLink': parts('TextLink'),
    '@/lib/theme': { radius: {}, textStyles: {}, stackFromScale: 1.35, minTouch: 48 },
    '@/lib/useAnnounce': { useAnnounce: () => {} },
    '@/lib/useColors': { useColors: () => ({}) },
    './enquiry': enquiry,
    './productWords': productWords,
  });
  return all(loaded[name]!(props));
}

/** An element's styles as the phone would merge them. */
const styled = (props: Record<string, unknown>): Record<string, unknown> =>
  Object.assign({}, ...[props.style].flat(3).filter(Boolean));

/** The styles of the view that holds `child` directly. */
const holder = (drawn: Drawn[], child: (each: Drawn) => boolean) => {
  const found = of(drawn, 'View').find((props) => [props.children].flat(3).some((each) => each && child(each as Drawn)));
  assert.ok(found);
  return styled(found);
};

const SELLER = { id: 'a', name: 'A Traders', price: '₹400', inStock: true, stock: 'In stock', dispatch: null };

test('with large text a compared shop is a plain column: the name whole, its price under it', () => {
  const card = (fontScale: number) => {
    const drawn = drawnRow('./CompareSellers.tsx', 'SellerCompareCard', fontScale, {
      seller: SELLER,
      unit: 'bag',
      onEnquire: () => {},
    });
    const name = (each: Drawn) => each.props?.accessibilityRole === 'header';
    const who = of(drawn, 'View').find((props) => [props.children].flat(3).some((each) => each && name(each as Drawn)))!;
    const head = holder(drawn, (each) => [each.props?.children].flat(3).some((inner) => inner && name(inner as Drawn)));
    return { head, who: styled(who) };
  };
  const large = card(2);
  assert.equal(large.head.flexDirection, 'column');
  assert.equal(large.head.flexWrap, 'nowrap');
  // In a column a basis would be a height.
  assert.equal(large.who.flexBasis, undefined);
  const usual = card(1);
  assert.equal(usual.head.flexDirection, 'row');
  assert.equal(usual.head.flexWrap, 'wrap');
  assert.equal(usual.who.flexBasis, 150);
});

test('with large text a shop card and a sent enquiry put the name on a line of its own', () => {
  const row = (file: string, name: string, words: string, fontScale: number, props: object) => {
    const drawn = drawnRow(file, name, fontScale, props);
    const isHolder = (each: Drawn) =>
      [each.props?.children].flat(3).some((inner) => [(inner as Drawn | null)?.props?.children].flat(3).includes(words));
    const found = drawn.find(({ props: { children } }) =>
      [children].flat(3).some((each) => each && isHolder(each as Drawn)),
    );
    assert.ok(found);
    const { style } = found.props;
    const outer = styled({ style: typeof style === 'function' ? style({ pressed: false }) : style });
    const inner = [found.props.children].flat(3).find((each) => each && isHolder(each as Drawn)) as Drawn;
    return { outer, basis: styled(inner.props).flexBasis };
  };
  const seller = {
    id: 'a',
    name: 'A Traders',
    countLabel: '4 products',
    categories: [],
    products: [{ skuCode: 'x', name: 'River sand', price: '₹400', category: 'sand' }],
  };
  const rowsSent = [{ sellers: [{ sellerId: 'a', businessName: 'A Traders' }] }];
  const rows = (fontScale: number) => [
    row('./ShopCard.tsx', 'ShopCard', 'A Traders', fontScale, { seller, onEnquire: () => {} }),
    row('./ShopCard.tsx', 'ShopCard', 'River sand', fontScale, { seller, onEnquire: () => {} }),
    row('./SentEnquiryCards.tsx', 'SentCard', 'A Traders', fontScale, { rows: rowsSent }),
  ];
  for (const { outer, basis } of rows(2)) {
    assert.equal(outer.flexDirection, 'column');
    assert.equal(outer.flexWrap, 'nowrap');
    // In a column a basis would be a height.
    assert.equal(basis, undefined);
  }
  for (const { outer, basis } of rows(1)) {
    assert.equal(outer.flexDirection, 'row');
    assert.equal(outer.flexWrap, 'wrap');
    assert.equal(basis, 150);
  }
});

const LISTED = {
  product: { name: 'River sand', unit: 'mt', quantity: 2, shopCount: 0, priceRange: null, category: 'sand', imageUrl: null },
  pincode: null,
  onOpen: () => {},
  onQuantity: () => {},
  onRemove: () => {},
};

const isRemove = (each: Drawn) => each.props?.label === 'Remove';

test('Remove takes a tap on its own words, not across the card', () => {
  const drawn = drawnRow('./ListItemCard.tsx', 'ListItemCard', 1, LISTED);
  assert.equal(holder(drawn, isRemove).alignItems, 'flex-start');
});

test('the quantity pad on iPhone has a Done key', () => {
  const [box] = of(drawnRow('./ListItemCard.tsx', 'ListItemCard', 1, LISTED), 'TextInput');
  assert.equal(box?.returnKeyType, 'done');
});

test('the quantity box grows taller with the text, so the digits keep their tops', () => {
  const height = (fontScale: number) =>
    styled(of(drawnRow('./ListItemCard.tsx', 'ListItemCard', fontScale, LISTED), 'TextInput')[0]!).minHeight;
  assert.equal(height(2), 64);
  assert.equal(height(3.1), 80);
});

test('the quantity box widens with the text, and stays 112 at the usual size', () => {
  const box = (fontScale: number) => {
    const [input] = of(drawnRow('./ListItemCard.tsx', 'ListItemCard', fontScale, LISTED), 'TextInput');
    return styled(input!).width;
  };
  assert.equal(box(0.85), 112);
  assert.equal(box(1), 112);
  assert.equal(box(2), 224);
  // Past this the digits stop growing, so the box does too.
  assert.equal(box(3.1), 280);
});
