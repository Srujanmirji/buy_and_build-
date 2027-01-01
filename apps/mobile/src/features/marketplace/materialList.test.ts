import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_LIST,
  MAX_ITEMS,
  addItem,
  arrange,
  buildList,
  claimList,
  listOutcome,
  listShops,
  listedProducts,
  parseList,
  removeItems,
  restoreList,
  sendProblem,
  setQuantity,
  shopDetail,
  startPlan,
  unsoldByPicked,
  writeList,
  type ListRow,
  type MaterialList,
  LIST_FULL,
  addedWords,
  listButton,
  keptPlan,
} from './materialList.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const full = (count: number): MaterialList => {
  let list = EMPTY_LIST;
  for (let i = 0; i < count; i += 1) list = addItem(list, `SKU-${i}`);
  return list;
};
const row = (skuCode: string, shop: string | null, inStock = true): ListRow => ({
  skuCode,
  name: `${skuCode} name`,
  unit: 'bag',
  category: 'cement',
  imageUrl: null,
  priceRange: { lowPaise: 38_000, highPaise: 41_000 },
  sellerId: shop,
  sellerName: shop && `${shop} Traders`,
  inStock,
});

test('a list the phone could not have written reads as empty, or trimmed', () => {
  for (const held of [null, '', 'nonsense', '[]', 'null', '{"i":"x"}']) {
    assert.deepEqual(parseList(held).items, [], String(held));
  }
  const many = Array.from({ length: 30 }, (_, i) => [`SKU-${i}`, 1]);
  assert.equal(parseList(JSON.stringify({ i: many, s: [] })).items.length, MAX_ITEMS);
  const odd = {
    i: [['A', 2], ['A', 3], ['bad code', 1], [5, 1], ['B', -1], ['C', 1.5], ['D', 2_000_000], null],
    s: [1, uuid(1), uuid(1)],
  };
  assert.deepEqual(parseList(JSON.stringify(odd)), {
    items: [
      ['A', 2],
      ['B', 0],
      ['C', 0],
      ['D', 0],
    ],
    shopIds: [uuid(1)],
  });
});

test('a product is listed once, up to twenty, with no quantity until one is given', () => {
  const one = addItem(EMPTY_LIST, 'A');
  assert.deepEqual(one.items, [['A', 0]]);
  assert.equal(addItem(one, 'A'), one);
  const twenty = full(MAX_ITEMS);
  assert.equal(addItem(twenty, 'MORE'), twenty);
});

test('a quantity stays a whole number from none to ten lakh', () => {
  const list = addItem(EMPTY_LIST, 'A');
  assert.deepEqual(setQuantity(list, 'A', 50).items, [['A', 50]]);
  for (const bad of [-1, 1.5, 1_000_001, Number.NaN])
    assert.equal(setQuantity(list, 'A', bad), list);
});

test('shops a product was added from are kept, five at most, and go when the list empties', () => {
  let list = EMPTY_LIST;
  for (let i = 0; i < 7; i += 1) list = addItem(list, `SKU-${i}`, uuid(i));
  assert.deepEqual(list.shopIds, [2, 3, 4, 5, 6].map(uuid));
  const emptied = removeItems(
    list,
    list.items.map(([code]) => code),
  );
  assert.deepEqual(emptied, { items: [], shopIds: [] });
});

test('the largest list is under 2 KB on the phone', () => {
  let list = claimList(EMPTY_LIST, uuid(999));
  for (let i = 0; i < MAX_ITEMS; i += 1) {
    const code = String(i).padStart(40, 'A');
    list = setQuantity(addItem(list, code, uuid(i)), code, 1_000_000);
  }
  assert.equal(list.items.length, MAX_ITEMS);
  assert.equal(list.shopIds.length, 5);
  assert.ok(Buffer.byteLength(writeList(list)) < 2048, String(Buffer.byteLength(writeList(list))));
  assert.deepEqual(parseList(writeList(list)), list);
});

test('undo puts back what was removed or cleared, keeping what came since', () => {
  const before = setQuantity(addItem(addItem(EMPTY_LIST, 'A', uuid(1)), 'B'), 'A', 4);
  const removed = setQuantity(removeItems(before, ['A']), 'B', 9);
  assert.deepEqual(restoreList(removed, before).items, [
    ['A', 4],
    ['B', 9],
  ]);
  const cleared = addItem(EMPTY_LIST, 'C');
  assert.deepEqual(restoreList(cleared, before), {
    items: [
      ['A', 4],
      ['B', 0],
      ['C', 0],
    ],
    shopIds: [uuid(1)],
  });
  assert.equal(restoreList(full(MAX_ITEMS), before).items.length, MAX_ITEMS);
});

test('a guest’s list stays when they sign in; another person’s does not', () => {
  const guest = addItem(EMPTY_LIST, 'A');
  const mine = claimList(guest, uuid(1));
  assert.deepEqual(mine.items, [['A', 0]]);
  assert.equal(claimList(mine, uuid(1)), mine);
  assert.deepEqual(claimList(mine, uuid(2)), { items: [], shopIds: [], owner: uuid(2) });
  // Emptied by hand, it still knows whose it is.
  assert.equal(removeItems(mine, ['A']).owner, uuid(1));
});

test('a product missing from the answer is withdrawn, and one nobody sells is not', () => {
  const list = setQuantity(addItem(addItem(addItem(EMPTY_LIST, 'A'), 'B'), 'GONE'), 'A', 3);
  const { products, withdrawn } = listedProducts(list.items, [
    row('A', 'x'),
    row('A', 'y'),
    row('B', null),
  ]);
  assert.deepEqual(withdrawn, ['GONE']);
  assert.deepEqual(
    products.map(({ skuCode, quantity, shopCount }) => [skuCode, quantity, shopCount]),
    [
      ['A', 3, 2],
      ['B', 0, 0],
    ],
  );
});

const ROWS = [
  row('A', 'part'),
  row('B', 'part'),
  row('A', 'all'),
  row('B', 'all'),
  row('C', 'all', false),
  row('A', 'none', false),
  row('C', null),
];

test('shops are ordered by items in stock, then items sold, then name', () => {
  const shops = listShops(['A', 'B', 'C'], ROWS);
  assert.deepEqual(
    shops.map(({ id, sells, inStock }) => [id, sells, inStock]),
    [
      ['all', 3, 2],
      ['part', 2, 2],
      ['none', 1, 0],
    ],
  );
  assert.deepEqual(
    shops.map((shop) => shopDetail(shop, 3)),
    [
      'Sells all 3 items. 1 is out of stock now',
      'Sells 2 of your 3 items',
      'Sells 1 of your 3 items. Out of stock now',
    ],
  );
  assert.equal(shopDetail({ id: 'x', name: 'X', sells: 1, inStock: 1 }, 1), 'Sells your item');
});

test('five shops with stock start ticked, never one with nothing in stock', () => {
  const shops = listShops(['A', 'B', 'C'], ROWS);
  assert.deepEqual(startPlan('k', shops, []).picked, ['all', 'part']);
  const six = listShops(
    ['A'],
    ['a', 'b', 'c', 'd', 'e', 'f'].map((shop) => row('A', shop)),
  );
  assert.deepEqual(startPlan('k', six, []).picked, ['a', 'b', 'c', 'd', 'e']);
});

test('a product added from a shop’s page starts with only that shop ticked, at the top', () => {
  const shops = listShops(['A', 'B', 'C'], ROWS);
  const plan = startPlan('k', shops, ['part']);
  assert.deepEqual(plan.picked, ['part']);
  assert.deepEqual(plan.order, ['part', 'all', 'none']);
  // Out of stock there: nobody else is ticked in its place.
  assert.deepEqual(startPlan('k', shops, ['none']).picked, []);
  // Gone from the answer: the usual start.
  assert.deepEqual(startPlan('k', shops, ['shut']).picked, ['all', 'part']);
});

test('the shops keep their order while the list changes, and new ones come last', () => {
  const plan = startPlan('k', listShops(['A', 'B'], ROWS), []);
  const later = listShops(['A'], [...ROWS, row('A', 'newest')]);
  assert.deepEqual(
    arrange(plan, later).map(({ id }) => id),
    [...plan.order, 'newest'],
  );
});

test('the sheet names what nobody picked sells', () => {
  const { products } = listedProducts(
    [
      ['A', 0],
      ['B', 0],
      ['C', 0],
    ],
    ROWS,
  );
  assert.deepEqual(unsoldByPicked(products, ROWS, ['part']), ['C name']);
  assert.deepEqual(unsoldByPicked(products, ROWS, ['all']), []);
  assert.deepEqual(unsoldByPicked(products, ROWS, []), []);
});

test('the request leaves out a quantity nobody gave, and an empty note', () => {
  const built = buildList({
    pincode: '580020',
    sellerIds: ['s'],
    items: [
      ['A', 0],
      ['B', 5],
    ],
    message: '  ',
  });
  assert.deepEqual(built, {
    ok: true,
    request: {
      pincode: '580020',
      sellerIds: ['s'],
      items: [{ skuCode: 'A' }, { skuCode: 'B', quantity: 5 }],
    },
  });
  assert.equal(
    buildList({ pincode: null, sellerIds: ['s'], items: [['A', 0]], message: '' }).ok,
    false,
  );
  assert.equal(
    buildList({ pincode: '580020', sellerIds: [], items: [['A', 0]], message: '' }).ok,
    false,
  );
  assert.equal(
    buildList({ pincode: '580020', sellerIds: ['s'], items: [], message: '' }).ok,
    false,
  );
});

const NAMES = {
  shops: { s1: 'Ravi Traders', s2: 'Hubli Steels', s3: 'Patil Hardware' },
  products: { A: 'UltraTech PPC', B: 'River sand', C: 'TMT bars' },
};

test('after a send, what reached a shop or was already there leaves the list', () => {
  const outcome = listOutcome(
    {
      shops: [
        { sellerId: 's1', businessName: 'Ravi Traders', sent: ['A', 'B'], alreadyAsked: [] },
        { sellerId: 's2', businessName: 'Hubli Steels', sent: [], alreadyAsked: ['A'] },
      ],
      unavailable: ['s3'],
      soldByNone: ['C'],
    },
    NAMES,
  );
  assert.deepEqual(outcome.done, ['A', 'B']);
  assert.equal(outcome.title, '1 shop will call you');
  assert.equal(outcome.isSent, true);
  assert.deepEqual(outcome.rows, [
    { id: 's1', name: 'Ravi Traders', words: 'Asked about 2 items', isSent: true },
    {
      id: 's2',
      name: 'Hubli Steels',
      words: 'You asked about 1 of these in the last 7 days.',
      isSent: false,
    },
  ]);
  assert.deepEqual(outcome.notes, [
    'Patil Hardware can’t take this enquiry.',
    'No shop you picked sells TMT bars. It is still on your list.',
  ]);
});

test('a list already asked about is not sent again, and still leaves', () => {
  const outcome = listOutcome(
    {
      shops: [{ sellerId: 's1', businessName: 'Ravi Traders', sent: [], alreadyAsked: ['A'] }],
      unavailable: [],
      soldByNone: [],
    },
    NAMES,
  );
  assert.equal(outcome.title, 'You asked these shops already');
  assert.deepEqual(outcome.done, ['A']);
  // No new enquiry, but there is an earlier one to look at.
  assert.equal(outcome.isSent, false);
  assert.equal(outcome.hasEnquiries, true);
});

test('when no shop could take it, nothing leaves the list', () => {
  const outcome = listOutcome({ shops: [], unavailable: ['s3'], soldByNone: ['A', 'B'] }, NAMES);
  assert.equal(outcome.title, 'Nothing was sent');
  assert.equal(outcome.isSent, false);
  assert.equal(outcome.hasEnquiries, false);
  assert.deepEqual(outcome.done, []);
  assert.deepEqual(outcome.notes, [
    'Patil Hardware can’t take this enquiry.',
    'No shop you picked sells UltraTech PPC and River sand. They are still on your list.',
  ]);
});

test('the daily limit also says the list is kept', () => {
  const words = 'You can ask 20 shops a day, and you have reached that. Try again tomorrow.';
  assert.equal(
    sendProblem(Object.assign(new Error(words), { code: 'ENQUIRY_DAILY_LIMIT' })),
    `${words} Your list is saved.`,
  );
  assert.equal(sendProblem(new Error('Check your connection.')), 'Check your connection.');
});

test('a card has one button: add, and once listed, see the list', () => {
  const done: string[] = [];
  const on = { add: () => done.push('add'), open: () => done.push('open') };
  const before = listButton(EMPTY_LIST, 'A', 'UltraTech PPC', on);
  assert.equal(before.label, 'Add to list');
  assert.equal(before.accessibilityLabel, 'Add UltraTech PPC to your list');
  before.onPress();
  const after = listButton(addItem(EMPTY_LIST, 'A'), 'A', 'UltraTech PPC', on);
  assert.equal(after.label, 'See your list');
  assert.equal(after.accessibilityLabel, 'See your list, UltraTech PPC is on it');
  after.onPress();
  assert.deepEqual(done, ['add', 'open']);
});

test('an add is announced once, a full list says so, and a repeat says nothing', () => {
  const one = addItem(EMPTY_LIST, 'A');
  assert.equal(addedWords(EMPTY_LIST, one, 'A'), 'Added to your list');
  assert.equal(addedWords(one, one, 'A'), null);
  let full = EMPTY_LIST;
  for (let i = 0; i < MAX_ITEMS; i += 1) full = addItem(full, `P${i}`);
  assert.equal(addedWords(full, addItem(full, 'Z'), 'Z'), LIST_FULL);
});

test('ticks stay while the list changes, for the same person at the same pincode', () => {
  const me = uuid(1);
  const shops = listShops(['A', 'B'], ROWS);
  const first = addItem(addItem(claimList(EMPTY_LIST, me), 'A', 'part'), 'B', 'all');
  const plan = { ...startPlan('580020', shops, first.shopIds, first.owner), picked: ['part'] };
  // Another add from a shop's page changes which shops are remembered, and in what order.
  const more = addItem(first, 'C', 'part');
  assert.deepEqual(more.shopIds, ['all', 'part']);
  assert.equal(keptPlan(plan, '580020', more), plan);
  assert.equal(keptPlan(plan, '580021', more), null);
  assert.equal(keptPlan(plan, '580020', claimList(more, uuid(2))), null);
  // A guest's ticks are still theirs once they sign in.
  const guest = startPlan('580020', shops, []);
  assert.equal(keptPlan(guest, '580020', more), guest);
  assert.equal(keptPlan(null, '580020', more), null);
});
