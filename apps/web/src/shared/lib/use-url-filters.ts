import { useSearchParams } from 'react-router';

/**
 * A list's fixed-choice filters and page, kept in the address so reload and Back
 * return to them. Not for anything typed: a name or number stays out of the URL.
 * Changes replace the history entry; an undefined or empty value is removed.
 */
export function useUrlFilters() {
  const [params, setParams] = useSearchParams();
  const update = (changes: Record<string, string | undefined>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  /** The value in the address, if it is one of `allowed`. */
  const choice = <T extends string>(key: string, allowed: readonly T[]): T | undefined =>
    allowed.find((value) => value === params.get(key));
  /** A page number from the address; 1 for anything else. */
  const pageAt = (key: string) => {
    const page = Number(params.get(key));
    return Number.isInteger(page) && page > 1 ? page : 1;
  };

  return { params, update, choice, pageAt };
}

/** Page 1 is the plain address. */
export const pageParam = (page: number) => (page > 1 ? String(page) : undefined);
