import { router } from 'expo-router';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { SavedSearch } from '@buybuild/contracts/types';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { RefreshError } from './RefreshError';
import { cardRows, isCramped, searchCardWords, type CardRow } from './savedCards';
import { searchFromWebUrl, searchParam } from './savedSearch';
import { SavedSearchCard, type SavedSearchCardProps } from './SavedSearchCard';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';

/**
 * Saved searches: a card's button runs one, the cross stops saving it. Each alerts
 * in the app on new matches, at most once a day; ten at most. The same list as
 * the website's, since it lives on the account.
 */
export function SavedSearches() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { remove } = useSavedSearchActions(userId);
  const { width, fontScale } = useWindowDimensions();
  const isSingle = isCramped(width, fontScale);
  const rows = cardRows(saved.data ?? [], true, isSingle);
  const refresh = (
    <RefreshControl {...refreshColors} refreshing={saved.isRefetching} onRefresh={() => void saved.refetch()} />
  );

  const open = (search: SavedSearch) =>
    // A website URL this app cannot read still opens the plain list.
    router.push(
      searchFromWebUrl(search.url) !== null
        ? { pathname: '/properties', params: { search: searchParam(search.url) } }
        : '/properties',
    );

  const card = (search: SavedSearch, shape: SavedSearchCardProps['shape']) => (
    <SavedSearchCard
      key={search.id}
      shape={shape}
      words={searchCardWords(search)}
      onOpen={() => open(search)}
      onRemove={() => remove.mutate(search.id)}
      isRemoving={remove.isPending}
    />
  );

  const renderRow = ({ item }: { item: CardRow<SavedSearch> }) => {
    if (item.shape === 'pair') return <View style={styles.pair}>{item.items.map((search) => card(search, 'half'))}</View>;
    // The picture-at-the-side card leaves too little room for a city name on a cramped screen.
    return card(item.items[0], item.shape === 'lead' || isSingle ? 'large' : 'row');
  };

  return (
    <>
      <View style={styles.notices}>
        {saved.error && saved.data ? (
          <RefreshError message={saved.error.message} onRetry={() => void saved.refetch()} />
        ) : null}
        {remove.error ? (
          <Text style={[textStyles.caption, styles.error, { color: c.danger }]} accessibilityRole="alert">
            {remove.error.message}
          </Text>
        ) : null}
      </View>
      {saved.data === undefined ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.waiting, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={saved.error ? refresh : undefined}
        >
          {saved.error ? (
            <LoadFailed error={saved.error} title="Couldn’t load your saved searches" onRetry={() => void saved.refetch()} />
          ) : (
            <View style={styles.edges}>
              <LoadingSkeleton label="Loading saved searches" variant="full" count={2} />
            </View>
          )}
        </ScrollView>
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          style={styles.list}
          contentContainerStyle={[styles.content, rows.length === 0 && styles.emptyContent, { paddingBottom: PAGE_END + tabSpace }]}
          data={rows}
          keyExtractor={(row) => row.items.map((search) => search.id).join('+')}
          renderItem={renderRow}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={NoSavedSearches}
          ListFooterComponent={rows.length > 0 ? AlertNote : null}
          refreshControl={refresh}
        />
      )}
    </>
  );
}

/** What saving a search does, under the list. */
function AlertNote() {
  const c = useColors();
  return (
    <View style={[styles.note, { backgroundColor: c.propertiesPale }]}>
      <View style={[styles.bell, { backgroundColor: c.properties }]}>
        <Icon name="bell" size={24} color={c.ink} />
      </View>
      <Text style={[textStyles.bodySmall, styles.noteWords, { color: c.ink }]}>
        When new listings match, we tell you in the app, at most once a day.
      </Text>
    </View>
  );
}

/** A photo card that shows where the Save search button is, then the way there. */
function NoSavedSearches() {
  const c = useColors();
  return (
    <View style={[styles.empty, { backgroundColor: c.page, borderColor: c.line }]}>
      <View style={styles.emptyPicture}>
        <Photo source={PICTURES.apartment} />
        {/* A picture of the control, not the control. */}
        <View style={[styles.mock, { backgroundColor: c.page }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="search" size={24} color={c.muted} />
          <View style={[styles.mockButton, { backgroundColor: c.ink }]}>
            <Icon name="bell" size={20} color={c.onInk} />
            <Text style={[textStyles.labelSmall, { color: c.onInk }]}>Save search</Text>
          </View>
        </View>
      </View>
      <View style={styles.emptyBody}>
        <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
          No saved searches
        </Text>
        <Text style={[textStyles.body, styles.emptyWords, { color: c.ink }]}>
          Save a search on Search and we’ll tell you when new listings match, at most once a day.
        </Text>
        <View style={styles.emptyButton}>
          <Button label="Search homes" onPress={() => router.push('/properties')} />
        </View>
      </View>
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  notices: { paddingHorizontal: pageEdge },
  error: { marginTop: 8 },
  edges: { paddingHorizontal: pageEdge },
  waiting: { flexGrow: 1, paddingTop: 20 },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 20, paddingHorizontal: pageEdge },
  emptyContent: { paddingTop: 24 },
  gap: { height: 12 },
  pair: { flexDirection: 'row', gap: 12 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  bell: { width: 48, height: 48, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  noteWords: { flex: 1 },
  empty: { overflow: 'hidden', borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  emptyPicture: { height: 336, justifyContent: 'flex-end', paddingHorizontal: 24, paddingBottom: 22 },
  mock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 10,
    paddingLeft: 16,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  mockButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.segment },
  emptyBody: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 20 },
  emptyWords: { marginTop: 6, maxWidth: 300 },
  emptyButton: { marginTop: 20 },
});
