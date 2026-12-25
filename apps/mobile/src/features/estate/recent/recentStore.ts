/**
 * The homes opened lately, kept on this phone only: a listing code and when,
 * nothing else. `recentHomes.ts` hands this the secure store (the one store the
 * app ships); the tests hand it a Map.
 */
import type { SecureBackend } from '../../../lib/tokenStore.ts';

/** The website's cap. Each row is read on its own, so it stays small. */
export const MAX_RECENT = 8;
/** A listing code, and nothing that could bend the address it is put into. */
const CODE = /^[\w-]{1,40}$/;

interface Viewed {
  code: string;
  at: number;
}

/** What the phone held, newest first. Anything else counts as nothing viewed. */
export function parseRecent(held: string | null): Viewed[] {
  try {
    const value: unknown = JSON.parse(held ?? '[]');
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (row): row is Viewed =>
          typeof row?.code === 'string' && CODE.test(row.code) && typeof row.at === 'number',
      )
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function createRecentStore(backend: SecureBackend, key: string) {
  // One write at a time, so a clear is never undone by a view still being saved.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work, work);
    last = done;
    return done;
  };
  const held = async () => parseRecent(await backend.getItemAsync(key).catch(() => null));

  return {
    read: () => inTurn(async () => (await held()).map((row) => row.code)),
    add: (code: string, at: number) =>
      inTurn(async () => {
        const rest = (await held()).filter((row) => row.code !== code);
        await backend.setItemAsync(
          key,
          JSON.stringify([{ code, at }, ...rest].slice(0, MAX_RECENT)),
        );
      }),
    // A phone that will not delete can often still overwrite, as with the session token.
    clear: () =>
      inTurn(() => backend.deleteItemAsync(key).catch(() => backend.setItemAsync(key, ''))),
  };
}

/** Skeleton only while there is nothing to show: one slow or failed listing does not hide the rest. */
export const isStillWaiting = (
  codes: readonly string[] | undefined,
  isLoading: boolean,
  shown: number,
) => codes === undefined || (isLoading && shown === 0);

export interface RecentRow<T> {
  kind: 'large' | 'pair' | 'row';
  items: T[];
}

/** As drawn: the newest large, the next two side by side, then rows. No pair where columns would break words. */
export function recentRows<T>(items: readonly T[], isCramped: boolean): RecentRow<T>[] {
  const hasPair = !isCramped && items.length > 2;
  return items.flatMap((item, at): RecentRow<T>[] => {
    if (at === 0) return [{ kind: 'large', items: [item] }];
    if (hasPair && at === 1) return [{ kind: 'pair', items: items.slice(1, 3) }];
    if (hasPair && at === 2) return [];
    return [{ kind: 'row', items: [item] }];
  });
}
