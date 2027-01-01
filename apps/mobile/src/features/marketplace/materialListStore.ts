/**
 * "Your list" on this phone. `useMaterialList.ts` hands this the secure store
 * (the one store the app ships); the tests hand it a Map.
 */
import type { SecureBackend } from '../../lib/tokenStore.ts';
import { EMPTY_LIST, parseList, writeList, type MaterialList } from './materialList.ts';

export function createMaterialListStore(backend: SecureBackend, key: string) {
  /** Null until the phone has been read. */
  let list: MaterialList | null = null;
  const listeners = new Set<() => void>();
  let reading: Promise<void> | null = null;
  // One write at a time, so a clear is never undone by a change still being saved.
  let writing: Promise<unknown> = Promise.resolve();

  const show = (next: MaterialList) => {
    list = next;
    listeners.forEach((listener) => listener());
  };
  const read = () =>
    (reading ??= backend
      .getItemAsync(key)
      .catch(() => null)
      .then((held) => show(parseList(held))));
  const save = () =>
    (writing = writing.then(() => {
      const now = list ?? EMPTY_LIST;
      if (now.items.length > 0 || now.owner)
        return backend.setItemAsync(key, writeList(now)).catch(() => undefined);
      // A phone that will not delete can often still overwrite, as with the session token.
      return backend
        .deleteItemAsync(key)
        .catch(() => backend.setItemAsync(key, ''))
        .catch(() => undefined);
    }));

  /** Shows at once when the phone has been read; before that, waits, so that the saved list is not lost. */
  const change = (edit: (current: MaterialList) => MaterialList): Promise<unknown> => {
    const apply = () => {
      const current = list ?? EMPTY_LIST;
      const next = edit(current);
      if (next === current) return writing;
      show(next);
      return save();
    };
    return list === null ? read().then(apply) : apply();
  };

  return {
    snapshot: () => list,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      void read();
      return () => void listeners.delete(listener);
    },
    change,
    // Always written, even over a list that could not be read.
    clear: () => change(() => ({ ...EMPTY_LIST })),
  };
}
