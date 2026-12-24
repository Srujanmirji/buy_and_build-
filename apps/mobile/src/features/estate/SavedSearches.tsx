import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import type { SavedSearch } from '@buybuild/contracts/types';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { ListingsMessage, LoadFailed } from './ListingsMessage';
import { RefreshError } from './RefreshError';
import { savedSearchLines, searchFromWebUrl, searchParam } from './savedSearch';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';

const LIST_TOP = 40;
/** 172 under the switch, as on Homes, less the list's own space. */
const MESSAGE_TOP = 172 - LIST_TOP;

/**
 * Saved searches: tap to run, bin to stop saving. Each alerts in the app on
 * new matches, at most once a day; ten at most. The same list as the
 * website's, since it lives on the account.
 */
export function SavedSearches() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { remove } = useSavedSearchActions(userId);

  const empty = () => {
    if (saved.isPending) return <LoadingSearches />;
    if (saved.error) {
      return (
        <LoadFailed
          top={MESSAGE_TOP}
          error={saved.error}
          title="Couldn’t load your saved searches"
          message={saved.error.message}
          onRetry={() => void saved.refetch()}
        />
      );
    }
    return (
      <ListingsMessage
        top={MESSAGE_TOP}
        icon="search"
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

  const row = ({ item }: { item: SavedSearch }) => {
    const { title, detail } = savedSearchLines(item.label);
    return (
      <View style={styles.row}>
        <Pressable
          onPress={() => open(item)}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          accessibilityHint="Runs this search"
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          <Text style={[textStyles.title, { color: c.ink }]}>{title}</Text>
          {detail ? <Text style={[textStyles.body, styles.detail, { color: c.muted }]}>{detail}</Text> : null}
        </Pressable>
        <View style={styles.bin}>
          <RoundIconButton
            icon="trash"
            iconSize={22}
            variant="plain"
            isQuiet
            label={`Stop saving ${item.label}`}
            isDisabled={remove.isPending}
            onPress={() => remove.mutate(item.id)}
          />
        </View>
      </View>
    );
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
      <FlatList
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: PAGE_END + tabSpace }]}
        data={saved.data ?? []}
        keyExtractor={(search) => search.id}
        renderItem={row}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={empty}
        ListFooterComponent={
          saved.data?.length ? (
            <Text style={[textStyles.body, styles.note, { color: c.ink }]}>
              When new homes match, we tell you in the app, at most once a day.
            </Text>
          ) : null
        }
        refreshControl={
          <RefreshControl {...refreshColors} refreshing={saved.isRefetching} onRefresh={() => void saved.refetch()} />
        }
      />
    </>
  );
}

/** Still grey bars where the title and filters of two searches will be. */
function LoadingSearches() {
  const c = useColors();
  const block = { backgroundColor: c.surface };
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading saved searches" style={styles.loading}>
      {[0, 1].map((row) => (
        <View key={row}>
          <View style={[styles.loadingTitle, block]} />
          <View style={[styles.loadingDetail, block]} />
        </View>
      ))}
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  notices: { paddingHorizontal: pageEdge },
  error: { marginTop: 8 },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingTop: LIST_TOP, paddingHorizontal: pageEdge },
  gap: { height: 40 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  open: { flex: 1, minHeight: minTouch },
  detail: { marginTop: 4 },
  // Pulled out so the bin, not the space around it, lines up with the margin.
  bin: { marginRight: -12 },
  note: { marginTop: 48 },
  loading: { gap: 40 },
  loadingTitle: { width: 204, height: 24, marginVertical: 5, borderRadius: radius.pill },
  loadingDetail: { width: 208, height: 14, marginTop: 9, marginBottom: 5, borderRadius: radius.pill },
  pressed: { opacity: 0.75 },
});
