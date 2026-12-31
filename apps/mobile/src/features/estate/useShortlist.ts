import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicListing, Shortlist } from '@buybuild/contracts/types';
import { Alert } from 'react-native';
import { useHiddenCodes } from '@/features/reveals/useHiddenCodes';
import { useSession } from '@/lib/sessionContext';
import { cardTitle } from './listingCard';
import { getShortlist, saveListing, unsaveListing } from './estate.client';
import { refusedChange } from './listingPage';

const keyFor = (userId: string | null) => ['shortlist', userId] as const;

/**
 * The saved homes (the heart on every card, and the Saved tab). Toggling shows
 * at once and puts it back if the server says no, so the heart never lies for
 * longer than a request.
 */
export function useShortlist() {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const { listings: hidden } = useHiddenCodes();
  const query = useQuery({
    queryKey: keyFor(userId),
    queryFn: getShortlist,
    enabled: userId !== null,
    // A blocked person's home leaves the list but stays saved: its heart says so, and unblocking brings it back.
    select: (data) => ({
      ...data,
      items: data.items.filter((listing) => !hidden.has(listing.listingCode)),
      noLongerListed: data.noLongerListed?.filter((stub) => !hidden.has(stub.listingCode)),
      savedCodes: data.items.map((listing) => listing.listingCode),
    }),
  });
  const savedCodes = new Set(query.data?.savedCodes);

  // With nothing loaded there is nothing to put back, and `setQueryData` ignores undefined.
  const putBack = (before: Shortlist | undefined) =>
    before
      ? queryClient.setQueryData(keyFor(userId), before)
      : void queryClient.resetQueries({ queryKey: keyFor(userId) });

  const toggle = useMutation({
    // `isTold`: a heart or a button has nowhere to say why it flipped back.
    mutationFn: ({ listing, save }: { listing: PublicListing; save: boolean; isTold?: boolean }) =>
      save ? saveListing(listing.listingCode) : unsaveListing(listing.listingCode),
    onMutate: async ({ listing, save }) => {
      await queryClient.cancelQueries({ queryKey: keyFor(userId) });
      const before = queryClient.getQueryData<Shortlist>(keyFor(userId));
      const items = (before?.items ?? []).filter(
        (item) => item.listingCode !== listing.listingCode,
      );
      // The homes no longer listed are not this toggle's to change: keep them.
      queryClient.setQueryData<Shortlist>(keyFor(userId), {
        ...before,
        items: save ? [listing, ...items] : items,
      });
      return { before };
    },
    onError: (error, { save, isTold }, context) => {
      putBack(context?.before);
      // Spoken by the screen reader as it opens, on both phones.
      if (isTold) Alert.alert(save ? 'Not saved' : 'Not removed', error.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyFor(userId) }),
  });

  // A home that dropped out has no card to toggle: removing it is a plain unsave.
  const removeGone = useMutation({
    mutationFn: (listingCode: string) => unsaveListing(listingCode),
    onMutate: async (listingCode) => {
      await queryClient.cancelQueries({ queryKey: keyFor(userId) });
      const before = queryClient.getQueryData<Shortlist>(keyFor(userId));
      if (before) {
        const noLongerListed = (before.noLongerListed ?? []).filter(
          (stub) => stub.listingCode !== listingCode,
        );
        queryClient.setQueryData<Shortlist>(keyFor(userId), { ...before, noLongerListed });
      }
      return { before };
    },
    onError: (_error, _code, context) => putBack(context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyFor(userId) }),
  });

  /** What the server refused last, naming the home: by then others may have been removed. */
  const refusal = () => {
    if (toggle.isError) {
      const { listing, save } = toggle.variables;
      const message = refusedChange(cardTitle(listing), save, toggle.error.message);
      return { code: listing.listingCode, message };
    }
    if (!removeGone.isError) return null;
    const code = removeGone.variables;
    const stubs = removeGone.context?.before?.noLongerListed;
    const title = stubs?.find((stub) => stub.listingCode === code)?.title;
    return { code, message: refusedChange(title, false, removeGone.error.message) };
  };

  return {
    isSignedIn: userId !== null,
    /** The list itself, for the Saved tab: newest saved first. */
    query,
    isSaved: (listingCode: string) => savedCodes.has(listingCode),
    toggle: (listing: PublicListing) =>
      toggle.mutate({ listing, save: !savedCodes.has(listing.listingCode), isTold: true }),
    /** Remove, or put back for Undo: saving again lands it at the top, as the server orders it. */
    setSaved: (listing: PublicListing, save: boolean) => toggle.mutate({ listing, save }),
    removeGone: (listingCode: string) => removeGone.mutate(listingCode),
    /** The one the server is being told about now. */
    removingGone: removeGone.isPending ? removeGone.variables : undefined,
    error: refusal(),
    /** Before the next change. One still being sent keeps its place, so it can say so if refused. */
    clearError: () => {
      if (toggle.isError) toggle.reset();
      if (removeGone.isError) removeGone.reset();
    },
  };
}
