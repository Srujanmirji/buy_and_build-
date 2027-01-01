/**
 * "Your list": the materials a buyer collects and asks up to five shops about
 * at once. The rules alone, apart from the screens and the phone, so they can
 * be tested without either.
 */
import type {
  MaterialEnquiryListRequest,
  MaterialEnquiryListResult,
  Sku,
} from '@buybuild/contracts/types';
import { MAX_MESSAGE, MAX_QUANTITY, initialPick, joined } from './enquiry.ts';

export const MAX_ITEMS = 20;
const MAX_SHOPS = 5;
/** What the API accepts as a code, so nothing else can be stored or asked for. */
const CODE = /^[A-Za-z0-9_-]{1,40}$/;

/** A product and how many of it; 0 is "not said". */
export type ListItem = readonly [skuCode: string, quantity: number];

export interface MaterialList {
  items: readonly ListItem[];
  /** Shops whose own page a product was added from: only these start ticked. */
  shopIds: readonly string[];
  /** Who was signed in, so that the next person to sign in doesn't find it. */
  owner?: string;
}

export const EMPTY_LIST: MaterialList = { items: [], shopIds: [] };

const isQuantity = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_QUANTITY;
const isCode = (value: unknown): value is string => typeof value === 'string' && CODE.test(value);

/** What the phone held. Anything else counts as nothing listed. */
export function parseList(held: string | null): MaterialList {
  try {
    const value = JSON.parse(held ?? '') as { i?: unknown; s?: unknown; o?: unknown } | null;
    const items = new Map<string, number>();
    for (const pair of Array.isArray(value?.i) ? value.i : []) {
      if (!Array.isArray(pair) || !isCode(pair[0]) || items.has(pair[0])) continue;
      items.set(pair[0], isQuantity(pair[1]) ? pair[1] : 0);
    }
    const shopIds = Array.isArray(value?.s) ? [...new Set(value.s.filter(isCode))] : [];
    return {
      items: [...items].slice(0, MAX_ITEMS),
      shopIds: shopIds.slice(0, MAX_SHOPS),
      ...(isCode(value?.o) ? { owner: value.o } : {}),
    };
  } catch {
    return EMPTY_LIST;
  }
}

/** Short names: the phone's secure store is for small values. */
export const writeList = ({ items, shopIds, owner }: MaterialList): string =>
  JSON.stringify({ i: items, s: shopIds, o: owner });

export const hasItem = (list: MaterialList, skuCode: string) =>
  list.items.some(([code]) => code === skuCode);

export const LIST_FULL = 'Your list is full';

/** A card's one button for a product: adds it, and once listed opens the list. */
export function listButton(
  list: MaterialList,
  skuCode: string,
  name: string,
  on: { add: () => void; open: () => void },
) {
  return hasItem(list, skuCode)
    ? {
        label: 'See your list',
        accessibilityLabel: `See your list, ${name} is on it`,
        onPress: on.open,
      }
    : { label: 'Add to list', accessibilityLabel: `Add ${name} to your list`, onPress: on.add };
}

/** What to say after an add: nothing when the product was listed already. */
export function addedWords(
  before: MaterialList,
  after: MaterialList,
  skuCode: string,
): string | null {
  if (after !== before) return 'Added to your list';
  return hasItem(before, skuCode) ? null : LIST_FULL;
}

/** The same list back when there is nothing to do, so no screen redraws. */
export function addItem(list: MaterialList, skuCode: string, shopId?: string): MaterialList {
  if (!CODE.test(skuCode) || hasItem(list, skuCode) || list.items.length >= MAX_ITEMS) return list;
  const shopIds = shopId
    ? [...list.shopIds.filter((id) => id !== shopId), shopId].slice(-MAX_SHOPS)
    : list.shopIds;
  return { ...list, items: [...list.items, [skuCode, 0]], shopIds };
}

export function setQuantity(list: MaterialList, skuCode: string, quantity: number): MaterialList {
  if (!isQuantity(quantity)) return list;
  return {
    ...list,
    items: list.items.map((item) => (item[0] === skuCode ? [skuCode, quantity] : item)),
  };
}

export function removeItems(list: MaterialList, codes: readonly string[]): MaterialList {
  const items = list.items.filter(([code]) => !codes.includes(code));
  if (items.length === list.items.length) return list;
  return { ...list, items, shopIds: items.length > 0 ? list.shopIds : [] };
}

/** Undo: what was there before, with anything changed or added since left as it is now. */
export function restoreList(list: MaterialList, before: MaterialList): MaterialList {
  const now = new Map(list.items);
  const was = new Set(before.items.map(([code]) => code));
  const items: ListItem[] = [
    ...before.items.map(([code, quantity]): ListItem => [code, now.get(code) ?? quantity]),
    ...list.items.filter(([code]) => !was.has(code)),
  ];
  return {
    ...list,
    items: items.slice(0, MAX_ITEMS),
    shopIds: [...new Set([...before.shopIds, ...list.shopIds])].slice(0, MAX_SHOPS),
  };
}

/** Somebody is signed in: a guest's list becomes theirs, and another person's is dropped. */
export function claimList(list: MaterialList, userId: string): MaterialList {
  if (list.owner === userId) return list;
  return { ...(list.owner ? EMPTY_LIST : list), owner: userId };
}

/** The part of a catalogue row the list reads: one per shop's offer on a product. */
export type ListRow = Pick<
  Sku,
  | 'skuCode'
  | 'name'
  | 'unit'
  | 'category'
  | 'imageUrl'
  | 'priceRange'
  | 'sellerId'
  | 'sellerName'
  | 'inStock'
>;

export interface ListedProduct extends Pick<
  ListRow,
  'skuCode' | 'name' | 'unit' | 'category' | 'imageUrl' | 'priceRange'
> {
  quantity: number;
  shopCount: number;
}

/** The listed products as the catalogue knows them. A code it did not answer is no longer sold. */
export function listedProducts(items: readonly ListItem[], rows: readonly ListRow[]) {
  const products: ListedProduct[] = [];
  const withdrawn: string[] = [];
  for (const [code, quantity] of items) {
    const offers = rows.filter((row) => row.skuCode === code);
    const [first] = offers;
    if (!first) {
      withdrawn.push(code);
      continue;
    }
    const { skuCode, name, unit, category, imageUrl, priceRange } = first;
    const shopCount = new Set(offers.flatMap((row) => row.sellerId ?? [])).size;
    products.push({ skuCode, name, unit, category, imageUrl, priceRange, quantity, shopCount });
  }
  return { products, withdrawn };
}

export interface ListShop {
  id: string;
  name: string;
  /** How many of the listed products it sells, and how many of those it has now. */
  sells: number;
  inStock: number;
}

/** The shops selling anything listed: most in stock first, then most sold, then by name. */
export function listShops(codes: readonly string[], rows: readonly ListRow[]): ListShop[] {
  const shops = new Map<string, { name: string; sells: Set<string>; inStock: Set<string> }>();
  for (const row of rows) {
    if (!row.sellerId || !codes.includes(row.skuCode)) continue;
    const shop = shops.get(row.sellerId) ?? {
      name: row.sellerName ?? '',
      sells: new Set(),
      inStock: new Set(),
    };
    shop.sells.add(row.skuCode);
    if (row.inStock) shop.inStock.add(row.skuCode);
    shops.set(row.sellerId, shop);
  }
  return [...shops]
    .map(([id, { name, sells, inStock }]) => ({
      id,
      name,
      sells: sells.size,
      inStock: inStock.size,
    }))
    .sort((a, b) => b.inStock - a.inStock || b.sells - a.sells || a.name.localeCompare(b.name));
}

/** "Sells 2 of your 3 items. 1 is out of stock now". */
export function shopDetail({ sells, inStock }: ListShop, total: number): string {
  const what =
    total === 1
      ? 'Sells your item'
      : sells === total
        ? `Sells all ${total} items`
        : `Sells ${sells} of your ${total} items`;
  const out = sells - inStock;
  if (out === 0) return what;
  return `${what}. ${inStock === 0 ? 'Out of stock now' : `${out} ${out === 1 ? 'is' : 'are'} out of stock now`}`;
}

/** The shops' order and ticks, worked out once and then only trimmed, so that neither changes unseen. */
export interface ShopPlan {
  /** Who and where it was worked out for. Later changes to the list leave the ticks alone. */
  pincode: string;
  owner?: string;
  order: readonly string[];
  picked: readonly string[];
}

export function startPlan(
  pincode: string,
  shops: readonly ListShop[],
  remembered: readonly string[],
  owner?: string,
): ShopPlan {
  const own = shops.filter((shop) => remembered.includes(shop.id));
  const ordered = [...own, ...shops.filter((shop) => !own.includes(shop))];
  // A buyer who added from a shop's page is not ticked into asking anyone else.
  const candidates = own.length > 0 ? own : shops;
  const picked = initialPick(candidates.map(({ id, inStock }) => ({ id, inStock: inStock > 0 })));
  return { pincode, owner, order: ordered.map(({ id }) => id), picked };
}

/** Nothing of one person's is offered to another who signs in after an expired session. */
export const isTheirs = (owner: string | undefined, list: MaterialList) =>
  owner === undefined || owner === list.owner;

/** The plan, while it still stands: a send drops it, and so does another place or person. */
export const keptPlan = (plan: ShopPlan | null, pincode: string | null, list: MaterialList) =>
  plan && plan.pincode === pincode && isTheirs(plan.owner, list) ? plan : null;

/** The shops in the plan's order; one it has not met goes last. */
export function arrange(plan: ShopPlan, shops: readonly ListShop[]): ListShop[] {
  const place = ({ id }: ListShop) => {
    const at = plan.order.indexOf(id);
    return at === -1 ? plan.order.length : at;
  };
  return [...shops].sort((a, b) => place(a) - place(b));
}

/** Names of the products none of the ticked shops sells. Nothing to say with nobody ticked. */
export function unsoldByPicked(
  products: readonly ListedProduct[],
  rows: readonly ListRow[],
  picked: readonly string[],
): string[] {
  if (picked.length === 0) return [];
  return products
    .filter(
      ({ skuCode }) =>
        !rows.some((row) => row.skuCode === skuCode && picked.includes(row.sellerId ?? '')),
    )
    .map(({ name }) => name);
}

export function buildList({
  pincode,
  sellerIds,
  items,
  message,
}: {
  pincode: string | null;
  sellerIds: readonly string[];
  items: readonly ListItem[];
  message: string;
}): { ok: true; request: MaterialEnquiryListRequest } | { ok: false; error: string } {
  if (pincode === null)
    return { ok: false, error: 'Set your pincode first, so we know which shops serve it.' };
  if (items.length === 0) return { ok: false, error: 'Nothing on your list can be asked about.' };
  if (sellerIds.length === 0) return { ok: false, error: 'Pick at least one shop.' };
  const note = message.trim();
  if (note.length > MAX_MESSAGE)
    return { ok: false, error: `Keep the note under ${MAX_MESSAGE} characters.` };
  return {
    ok: true,
    request: {
      pincode,
      sellerIds: [...sellerIds],
      items: items.map(([skuCode, quantity]) =>
        quantity > 0 ? { skuCode, quantity } : { skuCode },
      ),
      ...(note ? { message: note } : {}),
    },
  };
}

/** The names of what was asked, kept from before the send empties the list. */
export interface SentNames {
  shops: Readonly<Record<string, string>>;
  products: Readonly<Record<string, string>>;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What to tell the buyer after a send, and which codes leave the list. */
export function listOutcome(
  { shops, unavailable, soldByNone }: MaterialEnquiryListResult,
  names: SentNames,
) {
  const done = [...new Set(shops.flatMap((shop) => [...shop.sent, ...shop.alreadyAsked]))];
  const told = shops.filter((shop) => shop.sent.length > 0).length;
  const title =
    told > 0
      ? `${count(told, 'shop')} will call you`
      : done.length > 0
        ? 'You asked these shops already'
        : 'Nothing was sent';
  const rows = shops.map(({ sellerId, businessName, sent, alreadyAsked }) => {
    const words = [
      sent.length > 0 ? `Asked about ${count(sent.length, 'item')}` : '',
      alreadyAsked.length > 0
        ? `You asked about ${alreadyAsked.length} of these in the last 7 days.`
        : '',
    ].filter(Boolean);
    return {
      id: sellerId,
      name: businessName,
      words: words.join('. ') || 'Sells nothing on your list',
      isSent: sent.length > 0,
    };
  });
  const left = soldByNone.flatMap((code) => names.products[code] ?? []);
  const notes = [
    // The same words whatever the reason, which the server does not give.
    ...unavailable.map((id) => `${names.shops[id] ?? 'One shop'} can’t take this enquiry.`),
    ...(left.length > 0
      ? [
          `No shop you picked sells ${joined(left)}. ${left.length === 1 ? 'It is' : 'They are'} still on your list.`,
        ]
      : []),
  ];
  return { title, isSent: told > 0, hasEnquiries: done.length > 0, rows, notes, done };
}

/** The server's sentence for a send that failed; at the daily limit, also that nothing is lost. */
export function sendProblem(error: Error & { code?: string }): string {
  return error.code === 'ENQUIRY_DAILY_LIMIT'
    ? `${error.message} Your list is saved.`
    : error.message;
}
