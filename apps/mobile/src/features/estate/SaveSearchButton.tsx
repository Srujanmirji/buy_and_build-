import { router } from 'expo-router';
import type { ListingPurpose } from './estate.client';
import {
  MAX_SAVED_URL,
  isSavedAs,
  savedSearchLabel,
  searchParam,
  shortLabel,
  urlToSave,
  webSearchUrl,
} from './savedSearch';
import { savedQuery, type SearchFilters } from './searchFilters';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';
import { usePush } from '@/features/notifications/PushProvider';
import { Button } from '@/features/ui/Button';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';

/**
 * Saves this search to the account, or removes it if it is already saved.
 * Signed out, it goes to sign-in and comes back to the same search.
 */
export function SaveSearchButton({
  purpose,
  filters,
  onNote,
  isLarge = false,
  isDark = false,
}: {
  purpose: ListingPurpose;
  filters: SearchFilters;
  /** What happened, said under the count. */
  onNote: (note: string) => void;
  /** The main button of a card, not the small words beside the count. */
  isLarge?: boolean;
  /** With `isLarge`, dark and small: on a tinted note, where another button is the main one. */
  isDark?: boolean;
}) {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { save, remove } = useSavedSearchActions(userId);
  const { offer: offerPush } = usePush();
  const url = webSearchUrl(purpose, filters);
  const match = saved.data?.find((search) => isSavedAs(search, url));
  const isBusy = save.isPending || remove.isPending || saved.isLoading;

  const press = () => {
    if (!userId) {
      router.push(
        `/auth?next=${encodeURIComponent(`/properties?search=${encodeURIComponent(searchParam(url))}`)}`,
      );
      return;
    }
    // Saving unseen could replace an older search at the same address.
    if (!saved.data) {
      void saved.refetch();
      onNote('Your saved searches did not load. Try again.');
      return;
    }
    if (match) {
      remove.mutate(match.id, {
        onSuccess: () => onNote('Removed from your saved searches.'),
        onError: (error) => onNote(error.message),
      });
      return;
    }
    const address = urlToSave(url, saved.data);
    if (address.length > MAX_SAVED_URL) {
      onNote('This search is too long to save. Use fewer words or filters, then save it.');
      return;
    }
    // The alert runs this query: the filters without paging or order.
    save.mutate(
      {
        label: shortLabel(savedSearchLabel(purpose, filters)),
        url: address,
        query: savedQuery(purpose, filters),
      },
      {
        onSuccess: () => {
          const unchecked = filters.available ? ' Alerts do not check the available date.' : '';
          onNote(
            `Saved. We will tell you when new listings match, at most once a day.${unchecked}`,
          );
          // A first saved search is the moment to ask about push (N4).
          offerPush();
        },
        onError: (error) => onNote(error.message),
      },
    );
  };

  const accessibilityLabel = match ? 'Saved search. Remove it' : 'Save this search';
  if (isLarge) {
    return (
      <Button
        label={match ? 'Saved' : 'Save search'}
        variant={isDark ? (match ? 'secondary' : 'dark') : match ? 'soft' : 'primary'}
        size={isDark ? 'small' : 'regular'}
        onPress={press}
        isLoading={isBusy}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }
  return (
    <TextLink
      label={match ? 'Saved' : 'Save search'}
      onPress={press}
      isDisabled={isBusy}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
