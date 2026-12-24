import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { ProviderFeature } from '@/features/trades/ProviderFeature';
import { ProviderRow } from '@/features/trades/ProviderRow';
import { directoryHeading, providerPlace, tradeAndPlace, tradeNoun, tradePlural } from '@/features/trades/providerDisplay';
import { SEARCH_WORDS_MAX, areaNote } from '@/features/trades/providerSearch';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** In the order the design draws them. */
const TRADE_CHIPS = ['contractors', 'electricians', 'plumbers', 'architects'] as const;

/**
 * The whole trade directory, by trade, by words and by area. All three live in
 * the route (`?trade=&q=&all=`), so a trade tapped on Home opens on it even
 * when this tab is already there.
 */
export default function ServiceSearch() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const [isPickingArea, setPickingArea] = useState(false);
  const { trade: tradeParam, q = '' } = useLocalSearchParams<{ trade?: string; q?: string }>();
  const trade = tradeParam || null;
  const area = useDirectoryArea();
  // The words being typed. They are searched for on the keyboard's search key, on
  // leaving the field, once cleared, or with a tap that changes the search.
  const [words, setWords] = useState(q);
  // Home can open another search here. Not a `key`: that would close the keyboard on "Clear search".
  const [shownFor, setShownFor] = useState(q);
  if (q !== shownFor) {
    setShownFor(q);
    setWords(q);
  }
  const search = (next: string) => {
    if (next !== q) router.setParams({ q: next });
  };
  const { data, error, refetch, isRefetching, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    useProviders({ trade, city: area.city, q }, area.isReady);
  const clearSearch = () => {
    // Words not searched for yet leave `q` as it was, so clearing the route alone would keep them.
    setWords('');
    router.setParams({ trade: '', q: '' });
  };
  const openArea = () => {
    search(words.trim());
    setPickingArea(true);
  };
  const refresh = () => void (area.canRetry && !area.isAll ? area.retry() : refetch());
  const isFiltered = trade !== null || q !== '';

  const empty = () => {
    if (error) return <LoadFailed error={error} title="Couldn’t load businesses" onRetry={refresh} />;
    if (!data) {
      return (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading businesses" variant="full" count={1} />
          <LoadingSkeleton label="Loading businesses" variant="row" count={2} />
        </View>
      );
    }
    const clear = { label: 'Clear search', onPress: clearSearch };
    const everywhere = { label: 'Show all areas', onPress: () => router.setParams({ all: area.pincode ?? '', q: words.trim() }) };
    const what = tradeNoun(trade, 0);
    return (
      <ScreenState
        kind="empty"
        title={`No ${what}${q === '' ? '' : ` for “${q}”`} listed${area.city === null ? '' : ` in ${area.city}`} yet`}
        message="New businesses appear here as soon as they are listed."
        action={area.city !== null ? everywhere : isFiltered ? clear : undefined}
        secondaryAction={area.city !== null && isFiltered ? clear : undefined}
      />
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Search' }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={data?.items ?? []}
        keyExtractor={(provider) => provider.listingCode}
        refreshControl={<RefreshControl {...refreshColors} refreshing={isRefetching && !isFetchingNextPage} onRefresh={refresh} />}
        ListHeaderComponent={
          <View>
            <ScreenHeader title="Search" />
            <View style={styles.controls}>
              <SearchPill
                value={words}
                onChangeText={(next) => {
                  setWords(next);
                  if (next === '') search('');
                }}
                onSubmit={search}
                onBlur={() => search(words.trim())}
                placeholder="Search by trade or business"
                maxLength={SEARCH_WORDS_MAX}
              />
              <View style={styles.chips} accessibilityLabel="Trade">
                {TRADE_CHIPS.map((id) => (
                  <Chip
                    key={id}
                    label={tradePlural(id)}
                    isSelected={id === trade}
                    // No "All" is drawn: tapping the chosen trade again shows every trade.
                    onPress={() => router.setParams({ trade: id === trade ? '' : id, q: words.trim() })}
                  />
                ))}
              </View>
              {data && data.total > 0 ? (
                <Text
                  style={[textStyles.label, styles.heading, { color: c.muted }]}
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                >
                  {directoryHeading({ total: data.total, trade, city: area.city, q })}
                </Text>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={empty}
        renderItem={({ item, index }) => (
          <View style={index === 0 ? styles.feature : index === 1 ? styles.firstRow : styles.row}>
            {index === 0 ? (
              <ProviderFeature provider={item} />
            ) : (
              <ProviderRow provider={item} index={index - 1} detail={trade === null ? tradeAndPlace(item) : providerPlace(item)} />
            )}
          </View>
        )}
        ListFooterComponent={
          data ? (
            <View style={styles.footer}>
              {error && !isFetchNextPageError && data.items.length > 0 ? <RefreshError message={error.message} onRetry={refresh} /> : null}
              {isFetchNextPageError ? (
                <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
                  Could not load more. Try again.
                </Text>
              ) : null}
              {/* A button, not load-on-scroll: the count above says how many are left. */}
              {hasNextPage ? (
                <Button label="Show more" variant="secondary" isLoading={isFetchingNextPage} onPress={() => void fetchNextPage()} />
              ) : null}
              <View style={styles.area}>
                <Text style={[textStyles.caption, { color: c.muted }]}>{areaNote({ ...area, isListed: true })}</Text>
                <TextLink label={area.pincode === null ? 'Add your pincode' : 'Change your area'} onPress={openArea} />
              </View>
            </View>
          ) : null
        }
      />
      <StatusBarCover />
      <AreaSheet isVisible={isPickingArea} onClose={() => setPickingArea(false)} area={area} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  controls: { paddingHorizontal: pageEdge, paddingTop: 16, gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // 44 under the chips, of which the column's own gap is 16.
  heading: { marginTop: 28 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 44, gap: 40 },
  feature: { paddingHorizontal: pageEdge, paddingTop: 16 },
  firstRow: { paddingHorizontal: pageEdge, paddingTop: 40 },
  row: { paddingHorizontal: pageEdge, paddingTop: 24 },
  footer: { paddingHorizontal: pageEdge, paddingTop: 32, gap: 16 },
  area: { alignItems: 'flex-start' },
});
