import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { BlockedPeople } from '@buybuild/contracts/types';
import { useSession } from '@/lib/sessionContext';
import { blockedPeopleQuery } from './useBlocks';

const NONE = { listings: new Set<string>(), providers: new Set<string>() };

// Outside the hook, so the sets are built once per answer and not on every render.
// An older server sends no codes.
const codesOf = ({ hiddenListingCodes = [], hiddenProviderCodes = [] }: BlockedPeople) => ({
  listings: new Set(hiddenListingCodes),
  providers: new Set(hiddenProviderCodes),
});

/**
 * What people the user blocked have live, for the lists to leave out. It is
 * read from the Blocked people answer, so a block or an unblock, which loads
 * that again, changes every list. Nothing is hidden signed out, or while the
 * answer is not known: a list never waits for this.
 */
export function useHiddenCodes(): { listings: ReadonlySet<string>; providers: ReadonlySet<string> } {
  const { user } = useSession();
  return useQuery({ ...blockedPeopleQuery(user?.id ?? null), select: codesOf }).data ?? NONE;
}

interface PagedList {
  data: { isLastPageHidden: boolean } | undefined;
  hasNextPage: boolean;
  isFetching: boolean;
  isError: boolean;
  fetchNextPage: () => Promise<unknown>;
}

/** Loads on past a page with nothing left to show, so neither the list nor "Load more" stops at it. */
export function useSkipHiddenPages({ data, hasNextPage, isFetching, isError, fetchNextPage }: PagedList) {
  const shouldSkip = data?.isLastPageHidden === true && hasNextPage && !isFetching && !isError;
  useEffect(() => {
    if (shouldSkip) void fetchNextPage();
  }, [shouldSkip, fetchNextPage]);
}
