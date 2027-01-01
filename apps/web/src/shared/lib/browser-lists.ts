import { useEffect, useState } from 'react';

/**
 * Small lists one visitor keeps in their own browser: recently viewed
 * listings, listings to compare, saved searches, materials to ask shops about.
 *
 * Conveniences, not records. They are not shared across devices, can vanish
 * with cleared site data, and the server never sees them. Every read and
 * write survives storage being blocked (a private window) by acting empty.
 */
export interface SavedSearch {
  /** Path and query, e.g. `/properties/search?city=Pune&bhk=2`. */
  url: string;
  label: string;
}

export const RECENTLY_VIEWED = { key: 'bnb.properties.recent', max: 8 } as const;
export const COMPARE = { key: 'bnb.properties.compare', max: 3 } as const;
export const SAVED_SEARCHES = { key: 'bnb.properties.saved-searches', max: 10 } as const;
/** "Your list" of materials; 20 is the most one enquiry takes. */
export const ENQUIRY_LIST = { key: 'bnb.materials.enquiry-list', max: 20 } as const;

const CHANGED = 'bnb:browser-list';
const EMPTY: never[] = [];
const cache = new Map<string, { raw: string | null; value: unknown[] }>();

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readList<T>(key: string): T[] {
  const raw = readRaw(key);
  const cached = cache.get(key);
  // The same array for the same stored text, or React re-renders forever.
  if (cached && cached.raw === raw) return cached.value as T[];

  let value: unknown[];
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : EMPTY;
    value = Array.isArray(parsed) ? parsed : EMPTY;
  } catch {
    value = EMPTY;
  }
  cache.set(key, { raw, value });
  return value as T[];
}

export function writeList<T>(key: string, items: readonly T[]): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event(CHANGED));
    return true;
  } catch {
    return false;
  }
}

/** Puts `item` first, drops any copy of it, and keeps at most `max`. */
export function withFirst<T>(items: readonly T[], item: T, max: number, same = Object.is): T[] {
  return [item, ...items.filter((existing) => !same(existing, item))].slice(0, max);
}

/** Tells lists on screen to read again, e.g. after sign-out removed them. */
export function announceBrowserListsChanged(): void {
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/** The list, kept current across tabs. Empty on the server and on first paint. */
export function useBrowserList<T>(key: string): T[] {
  const [items, setItems] = useState<T[]>(EMPTY);

  useEffect(() => {
    const read = () => setItems(readList<T>(key));
    read();
    return subscribe(read);
  }, [key]);

  return items;
}
