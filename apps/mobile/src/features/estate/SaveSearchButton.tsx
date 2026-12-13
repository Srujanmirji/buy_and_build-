import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { ListingPurpose } from './estate.client';
import { savedSearchLabel, searchParam, webSearchUrl } from './savedSearch';
import { searchParams, type SearchFilters } from './searchFilters';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';
import { usePush } from '@/features/notifications/PushProvider';
import { Icon } from '@/features/ui/Icon';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * Saves this search to the account, or removes it if it is already saved.
 * Signed out, it goes to sign-in and comes back to the same search.
 */
export function SaveSearchButton({
  purpose,
  filters,
  onNote,
}: {
  purpose: ListingPurpose;
  filters: SearchFilters;
  /** What happened, said under the toolbar. */
  onNote: (note: string) => void;
}) {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { save, remove } = useSavedSearchActions(userId);
  const { offer: offerPush } = usePush();
  const url = webSearchUrl(purpose, filters);
  const match = saved.data?.find((search) => search.url === url);
  const isBusy = save.isPending || remove.isPending;

  const press = () => {
    if (!userId) {
      router.push(
        `/auth?next=${encodeURIComponent(`/properties?search=${encodeURIComponent(searchParam(url))}`)}`,
      );
      return;
    }
    if (match) {
      remove.mutate(match.id, {
        onSuccess: () => onNote('Removed from your saved searches.'),
        onError: (error) => onNote(error.message),
      });
      return;
    }
    // The alert runs this query: the filters without paging or order.
    save.mutate(
      { label: savedSearchLabel(purpose, filters), url, query: searchParams(purpose, filters) },
      {
        onSuccess: () => {
          onNote('Saved. We will tell you when new homes match, at most once a day.');
          // A first saved search is the moment to ask about push (N4).
          offerPush();
        },
        onError: (error) => onNote(error.message),
      },
    );
  };

  return (
    <Pressable
      onPress={press}
      disabled={isBusy}
      style={({ pressed }) => [
        styles.button,
        match && styles.buttonOn,
        (pressed || isBusy) && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={match ? 'Saved search. Remove it' : 'Save this search'}
      accessibilityState={{ disabled: isBusy }}
    >
      <Icon name="heart" size={18} color={match ? colors.success : colors.ink} />
      <Text style={[styles.text, match && styles.textOn]}>{match ? 'Saved' : 'Save search'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surface,
  },
  buttonOn: { borderColor: colors.success, backgroundColor: colors.successPale },
  pressed: { opacity: 0.7 },
  text: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  textOn: { color: colors.success },
});
