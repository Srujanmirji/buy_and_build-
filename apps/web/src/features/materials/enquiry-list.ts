import { useEffect, useMemo, useState } from 'react';
import { ENQUIRY_LIST, readList, useBrowserList, writeList } from '../../shared/lib/browser-lists';
import { MAX_ENQUIRY_SELLERS } from './components/EnquireDialog';

/** One product on "Your list". No quantity means the buyer did not say. */
export interface EnquiryItem {
  skuCode: string;
  quantity: number | null;
  /** The shop whose own page it was added from. */
  sellerId?: string;
}

/** The same bounds the server holds: one bad entry would refuse the whole request. */
const SKU_CODE = /^[A-Za-z0-9_-]{1,40}$/;
export const QUANTITY_MAX = 1_000_000;

export function isQuantity(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= QUANTITY_MAX;
}

/** Storage is the visitor's to edit, so nothing in it is taken on trust. */
function cleanItems(raw: readonly unknown[]): EnquiryItem[] {
  const items = new Map<string, EnquiryItem>();
  for (const entry of raw) {
    const { skuCode, quantity, sellerId } = (entry ?? {}) as Partial<
      Record<keyof EnquiryItem, unknown>
    >;
    if (typeof skuCode !== 'string' || !SKU_CODE.test(skuCode) || items.has(skuCode)) continue;
    if (quantity !== null && !isQuantity(quantity)) continue;
    items.set(skuCode, {
      skuCode,
      quantity,
      ...(typeof sellerId === 'string' ? { sellerId } : {}),
    });
  }
  return [...items.values()].slice(0, ENQUIRY_LIST.max);
}

export function readEnquiryList(): EnquiryItem[] {
  return cleanItems(readList(ENQUIRY_LIST.key));
}

/** False when the browser will not keep it. */
export function writeEnquiryList(items: readonly EnquiryItem[]): boolean {
  return writeList(ENQUIRY_LIST.key, items);
}

export function addToEnquiryList(skuCode: string, sellerId?: string): 'added' | 'full' | 'blocked' {
  const items = readEnquiryList();
  if (items.some((item) => item.skuCode === skuCode)) return 'added';
  if (items.length >= ENQUIRY_LIST.max) return 'full';
  const item: EnquiryItem = { skuCode, quantity: null, ...(sellerId ? { sellerId } : {}) };
  return writeEnquiryList([...items, item]) ? 'added' : 'blocked';
}

export function setEnquiryQuantity(skuCode: string, quantity: number | null): boolean {
  return writeEnquiryList(
    readEnquiryList().map((item) => (item.skuCode === skuCode ? { ...item, quantity } : item)),
  );
}

/** Takes products off the list: one by hand, or those a send has delivered. */
export function removeFromEnquiryList(skuCodes: readonly string[]): boolean {
  return writeEnquiryList(readEnquiryList().filter((item) => !skuCodes.includes(item.skuCode)));
}

/** Undo: what was there comes back where it was, and changes made since are kept. */
export function restoreEnquiryList(before: readonly EnquiryItem[]): void {
  const now = new Map(readEnquiryList().map((item) => [item.skuCode, item]));
  const restored = before.map((item) => now.get(item.skuCode) ?? item);
  const added = [...now.values()].filter(
    (item) => !before.some((old) => old.skuCode === item.skuCode),
  );
  writeEnquiryList([...restored, ...added].slice(0, ENQUIRY_LIST.max));
}

/** The list, or null on the server and on first paint, which is not the same as empty. */
export function useEnquiryList(): EnquiryItem[] | null {
  const raw = useBrowserList<unknown>(ENQUIRY_LIST.key);
  const [isRead, setIsRead] = useState(false);
  useEffect(() => setIsRead(true), []);
  return useMemo(() => (isRead ? cleanItems(raw) : null), [raw, isRead]);
}

/** One shop's offer of one product, as the catalogue returns it. */
export interface EnquiryRow {
  skuCode: string;
  sellerId?: string | null;
  sellerName?: string | null;
  inStock: boolean | null;
}

export interface ListShop {
  id: string;
  name: string;
  /** Listed products it sells, and how many of those it has now. */
  codes: string[];
  inStock: number;
}

/** The shops that sell anything listed: most in stock first, then most sold, then by name. */
export function shopsFor(rows: readonly EnquiryRow[], items: readonly EnquiryItem[]): ListShop[] {
  const listed = new Set(items.map((item) => item.skuCode));
  const shops = new Map<string, ListShop>();
  for (const row of rows) {
    if (!row.sellerId || !listed.has(row.skuCode)) continue;
    const shop = shops.get(row.sellerId) ?? {
      id: row.sellerId,
      name: row.sellerName ?? 'Shop',
      codes: [],
      inStock: 0,
    };
    shops.set(row.sellerId, shop);
    if (shop.codes.includes(row.skuCode)) continue;
    shop.codes.push(row.skuCode);
    if (row.inStock) shop.inStock += 1;
  }
  return [...shops.values()].sort(
    (a, b) =>
      b.inStock - a.inStock || b.codes.length - a.codes.length || a.name.localeCompare(b.name),
  );
}

export interface ShopPick {
  pincode: string;
  /** The order on screen. It only loses shops or gains them at the end. */
  order: string[];
  picked: string[];
}

/**
 * The ticks are worked out once per pincode; after that a shop is only dropped,
 * so the buyer's number never goes to a shop they did not see ticked. Returns
 * `current` itself when nothing changed.
 */
export function reconcilePick(
  current: ShopPick | null,
  pincode: string,
  shops: readonly ListShop[],
  items: readonly EnquiryItem[],
): ShopPick {
  const ids = shops.map((shop) => shop.id);
  if (current === null || current.pincode !== pincode) {
    const from = new Set(items.map((item) => item.sellerId));
    const remembered = shops.filter((shop) => from.has(shop.id));
    // With a remembered shop, no other is ticked, even if that one has no stock.
    const picked = (remembered.length > 0 ? remembered : shops)
      .filter((shop) => shop.inStock > 0)
      .slice(0, MAX_ENQUIRY_SELLERS)
      .map((shop) => shop.id);
    const order = [...remembered.map((shop) => shop.id), ...ids.filter((id) => !from.has(id))];
    return { pincode, order, picked };
  }
  const order = [
    ...current.order.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !current.order.includes(id)),
  ];
  const picked = current.picked.filter((id) => ids.includes(id));
  const isSame = order.join() === current.order.join() && picked.length === current.picked.length;
  return isSame ? current : { pincode, order, picked };
}

/**
 * Undo, for the ticks: a shop that left the screen with what was removed comes
 * back as it was. A choice made since, about a shop still shown, is kept.
 */
export function restorePick(before: ShopPick | null, now: ShopPick | null): ShopPick | null {
  if (before === null || now === null || before.pincode !== now.pincode) return now;
  const lost = before.picked.filter((id) => !now.order.includes(id));
  return {
    pincode: now.pincode,
    order: [...before.order, ...now.order.filter((id) => !before.order.includes(id))],
    picked: [...now.picked, ...lost].slice(0, MAX_ENQUIRY_SELLERS),
  };
}
