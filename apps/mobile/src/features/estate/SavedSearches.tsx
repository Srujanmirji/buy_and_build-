import type { ReactElement } from 'react';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { SavedSearch } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { RefreshError } from './RefreshError';
import { searchFromWebUrl, searchParam } from './savedSearch';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';

/**
 * Saved searches (screen 12): tap to run, bin to stop saving. Each alerts in
 * the app on new matches, at most once a day; ten at most. The same list as
 * the website's, since it lives on the account.
 */
export function SavedSearches({ header }: { header: ReactElement }) {
  const c = useColors();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { remove } = useSavedSearchActions(userId);

  const empty = () => {
    if (saved.isPending) return <LoadingSkeleton label="Loading saved searches" variant="row" count={2} />;
    if (saved.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load your saved searches"
          message={saved.error.message}
          action={{ label: 'Try again', onPress: () => void saved.refetch() }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        title="No saved searches"
        message="Save a search on Search and we’ll tell you when new homes match, at most once a day."
        action={{ label: 'Search homes', onPress: () => router.push('/properties') }}
      />
    );
  };

  const open = (search: SavedSearch) =>
    // A website URL this app cannot read still opens the plain list.
    router.push(
      searchFromWebUrl(search.url) !== null
        ? { pathname: '/properties', params: { search: searchParam(search.url) } }
        : '/properties',
    );

  return (
    <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        data={saved.data ?? []}
        keyExtractor={(search) => search.id}
        renderItem={({ item }) => (
          <View style={[styles.row, { borderColor: c.border, backgroundColor: c.surface }]}>
            <Pressable
              onPress={() => open(item)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityHint="Runs this search"
              style={styles.open}
            >
              <Text style={[textStyles.headline, { color: c.ink }]}>{item.label}</Text>
              <Text style={[textStyles.footnote, { color: c.muted }]}>Alerts in the app, at most once a day</Text>
            </Pressable>
            <Pressable
              onPress={() => remove.mutate(item.id)}
              disabled={remove.isPending}
              accessibilityRole="button"
              accessibilityLabel={`Stop saving ${item.label}`}
              accessibilityState={{ disabled: remove.isPending }}
              style={({ pressed }) => [styles.bin, pressed && { backgroundColor: c.surfaceDim }]}
            >
              <Icon name="trash" size={20} color={c.muted} />
            </Pressable>
          </View>
        )}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <View style={{ backgroundColor: c.page }}>
            {header}
            {saved.error && saved.data ? (
              <RefreshError message={saved.error.message} onRetry={() => void saved.refetch()} />
            ) : null}
            {remove.error ? (
              <Text style={[textStyles.footnote, styles.error, { color: c.error }]} accessibilityRole="alert">
                {remove.error.message}
              </Text>
            ) : null}
          </View>
        }
        stickyHeaderIndices={[0]}
        ListEmptyComponent={empty}
        refreshing={saved.isRefetching}
        onRefresh={() => void saved.refetch()}
      />
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 20 },
  gap: { height: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 4,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  open: { flex: 1, gap: 2, paddingVertical: 12, minHeight: minTouch, justifyContent: 'center' },
  bin: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  error: { marginTop: 8 },
});
