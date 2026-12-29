import { useCallback } from 'react';
import { useSearchParams, type NavigateOptions } from 'react-router';

type FilterNavigationOptions = Pick<NavigateOptions, 'preventScrollReset'>;

/**
 * A filter that lives in the URL instead of in React state.
 *
 * Filters held in `useState` cannot be shared, bookmarked, linked to or
 * indexed — a filtered marketplace page is exactly the URL someone sends a
 * friend, and exactly the URL a search engine should land on. Reading them from
 * the query string fixes all of that for free, and the back button starts
 * working the way people expect.
 *
 * Two details that matter more than they look:
 *
 * The default value is never written to the URL. Otherwise landing on
 * /properties immediately rewrites it to
 * /properties?city=Hyderabad&sort=Relevance&tab=buy&category=All, which is
 * ugly, worse to share, and invites duplicate-content penalties on what is
 * really one page.
 *
 * Writes replace the history entry rather than pushing one. Typing eight
 * characters into a search box should not put eight entries between you and
 * the page you came from.
 */
export function useUrlFilter(
  key: string,
  fallback: string,
): [string, (next: string, options?: FilterNavigationOptions) => void];
export function useUrlFilter<T extends string>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): [T, (next: T, options?: FilterNavigationOptions) => void];
// Without an allowed set the value is free-form and widens to string; with one
// it narrows to that union, so a tab can only ever hold a tab's value.
export function useUrlFilter(
  key: string,
  fallback: string,
  allowed?: readonly string[],
): [string, (next: string, options?: FilterNavigationOptions) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key);

  // A URL is user-editable, so treat it as untrusted: an unrecognised value
  // falls back rather than putting the page into a state it cannot render.
  const value = raw !== null && (allowed === undefined || allowed.includes(raw)) ? raw : fallback;

  const setValue = useCallback(
    (next: string, options?: FilterNavigationOptions) => {
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next === fallback || next === '') {
            updated.delete(key);
          } else {
            updated.set(key, next);
          }
          return updated;
        },
        { replace: true, ...options },
      );
    },
    [fallback, key, setParams],
  );

  return [value, setValue];
}

/**
 * For a click that changes several keys at once, such as a filter that also
 * goes back to page 1: separate `useUrlFilter` writes would undo each other.
 * An undefined or empty value removes its key. The page stays where it is
 * scrolled, and a change that changes nothing is not a navigation.
 */
export function useUrlPatch() {
  const [params, setParams] = useSearchParams();
  const patch = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() === params.toString()) return;
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return [params, patch] as const;
}

/** A page number from the address: 1 for anything that is not a later page. */
export function pageAt(params: URLSearchParams, key: string): number {
  const page = Number(params.get(key));
  return Number.isInteger(page) && page > 1 ? page : 1;
}

/** Page 1 is the plain address. */
export const pageParam = (page: number) => (page > 1 ? String(page) : undefined);
