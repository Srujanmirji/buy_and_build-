import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { areaPlace } from '@/features/trades/areaFilter';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { DirectoryFooter } from '@/features/trades/DirectoryFooter';
import { WithSent } from '@/features/trades/InterestSent';
import { NoMatchBody } from '@/features/trades/NoMatch';
import { ProviderFeature } from '@/features/trades/ProviderFeature';
import { ProviderRow } from '@/features/trades/ProviderRow';
import {
  directoryHeading,
  noneListed,
  providerPlace,
  tradeAndPlace,
  tradePlural,
} from '@/features/trades/providerDisplay';
import { SEARCH_WORDS_MAX, areaNote } from '@/features/trades/providerSearch';
import { searchChips } from '@/features/trades/tradeLayout';
import { findTrade } from '@/features/trades/tradeList';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { NeighbourhoodFilter, NoneInAreas } from '@/features/trades/NeighbourhoodFilter';
import { Chip } from '@/features/ui/Chip';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/**
 * The whole trade directory, by trade, by words and by area. All three live in
 * the route (`?trade=&q=&all=`), so a search can be opened from anywhere, even
 * when this tab is already there.
 */
export default function ServiceSearch() {
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const [isPickingArea, setPickingArea] = useState(false);
  const { trade: tradeParam, q = '' } = useLocalSearchParams<{ trade?: string; q?: string }>();
  const trade = tradeParam || null;
  const area = useDirectoryArea();
  const interest = useSendInterest();
  const keyboard = useKeyboardInset();
  // The words being typed. They are searched for on the keyboard's search key, on
  // leaving the field, once cleared, or with a tap that changes the search.
  const [words, setWords] = useState(q);
  // A link can open another search here. Not a `key`: that would close the keyboard on "Clear search".
  const [shownFor, setShownFor] = useState(q);
  if (q !== shownFor) {
    setShownFor(q);
    setWords(q);
  }
  const search = (next: string) => {
    if (next !== q) router.setParams({ q: next });
  };
  const list = useProviders({ trade, city: area.city, areas: area.areas, q }, area.isReady);
  const { data, error, refetch, isRefetching, isFetchingNextPage } = list;
  const clearSearch = () => {
    // Words not searched for yet leave `q` as it was, so clearing the route alone would keep them.
    setWords('');
    router.setParams({ trade: '', q: '', areas: '', areasIn: '' });
  };
  const openArea = () => {
    search(words.trim());
    setPickingArea(true);
  };
  const refresh = () => void (area.canRetry && !area.isAll ? area.retry() : refetch());
  const isFiltered = trade !== null || q !== '';
  const chosen = trade === null ? null : (findTrade(trade)?.code ?? trade);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const empty = () => {
    if (error)
      return (
        <LoadFailed
          error={error}
          title="Couldn’t load businesses"
          tone="services"
          onRetry={refresh}
        />
      );
    // With more to come, all that has loaded is from people they blocked: the next page is on its way.
    if (!data || list.hasNextPage) {
      return (
        <View style={[styles.loading, sides]}>
          <LoadingSkeleton label="Loading businesses" variant="full" count={1} />
          <LoadingSkeleton label="Loading businesses" variant="row" count={2} />
        </View>
      );
    }
    if (area.areas.length > 0) return <NoneInAreas area={area} trade={trade} />;
    return (
      <View style={styles.none}>
        <View style={sides}>
          <Text
            style={[textStyles.titleSmall, { color: c.ink }]}
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {noneListed({ trade, district: area.city === null ? '' : ` in ${area.city}`, q })}
          </Text>
        </View>
        <NoMatchBody
          trade={trade ?? 'all'}
          area={area}
          onPick={(next) => router.setParams({ trade: next, q: '' })}
          onClear={isFiltered ? clearSearch : undefined}
          lift={-12}
        />
      </View>
    );
  };

  const header = (
    <View>
      <ScreenHeader title="Search" tone="services" top={12}>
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
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.chips}
          contentContainerStyle={[styles.chipRow, sides]}
          accessibilityLabel="Trade"
        >
          {searchChips(chosen).map((id) => (
            <Chip
              key={id}
              label={tradePlural(id)}
              isSelected={id === chosen}
              // No "All" is drawn: tapping the chosen trade again shows every trade.
              onPress={() => router.setParams({ trade: id === chosen ? '' : id, q: words.trim() })}
            />
          ))}
        </ScrollView>
      </ScreenHeader>
      <NeighbourhoodFilter area={area} trade={trade} q={q} />
      {data && data.total > 0 ? (
        <View style={[styles.heading, sides]}>
          <Text
            style={[textStyles.heading, { color: c.ink }]}
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {directoryHeading({ total: data.total, trade, city: areaPlace(area.city, area.areas), q })}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Search' }} />
      <WithSent interest={interest}>
        <FlatList
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          // With nothing found, a pincode box sits low: scrolling to it must not put the keyboard away.
          keyboardDismissMode={data?.total === 0 ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets
          style={{ backgroundColor: c.page, marginBottom: keyboard }}
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          data={data?.items ?? []}
          keyExtractor={(provider) => provider.listingCode}
          refreshControl={
            <RefreshControl
              {...refreshColors}
              refreshing={isRefetching && !isFetchingNextPage}
              onRefresh={refresh}
            />
          }
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item, index }) => {
            const place = trade === null ? tradeAndPlace(item) : providerPlace(item);
            return (
              <View style={[styles.item, sides]}>
                {index === 0 ? (
                  <ProviderFeature provider={item} place={place} interest={interest} isCut />
                ) : (
                  <ProviderRow provider={item} index={index} detail={place} interest={interest} />
                )}
              </View>
            );
          }}
          ListFooterComponent={
            data ? (
              <View>
                <DirectoryFooter list={list} onRetry={refresh} />
                <View style={[styles.area, sides]}>
                  <Text style={[textStyles.caption, { color: c.muted }]}>
                    {areaNote({ ...area, isListed: true })}
                  </Text>
                  <TextLink
                    label={area.pincode === null ? 'Add your pincode' : 'Change your area'}
                    onPress={openArea}
                  />
                </View>
              </View>
            ) : null
          }
        />
        <StatusBarCover tone="services" />
        <AreaSheet isVisible={isPickingArea} onClose={() => setPickingArea(false)} area={area} />
      </WithSent>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  // Out to the screen's edges, so the row scrolls off them.
  chips: { marginHorizontal: -pageEdge, flexGrow: 0 },
  chipRow: { gap: 8 },
  heading: { paddingTop: 24 },
  loading: { paddingTop: 24, gap: 12 },
  none: { paddingTop: 24 },
  item: { paddingTop: 12 },
  area: { paddingTop: 16, alignItems: 'flex-start' },
});
