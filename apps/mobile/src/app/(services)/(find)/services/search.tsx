import { useEffect, useRef, useState } from 'react';
import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { areaPlace } from '@/features/trades/areaFilter';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { DirectoryFooter } from '@/features/trades/DirectoryFooter';
import { WithSent } from '@/features/trades/InterestSent';
import { IconRow, RowsCard } from '@/features/trades/IconRow';
import { NoMatch } from '@/features/trades/NoMatch';
import { ProviderRow } from '@/features/trades/ProviderRow';
import {
  directoryHeading,
  noneListed,
  providerPlace,
  tradeAndPlace,
  tradePlural,
} from '@/features/trades/providerDisplay';
import { SEARCH_WORDS_MAX, areaNote } from '@/features/trades/providerSearch';
import { searchChips, suggestedKinds } from '@/features/trades/tradeLayout';
import { findTrade } from '@/features/trades/tradeList';
import { tradeIcon } from '@/features/trades/tradePhotos';
import { AskUsCard } from '@/features/trades/TintCard';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { NeighbourhoodFilter, NoneInAreas } from '@/features/trades/NeighbourhoodFilter';
import { Chip } from '@/features/ui/Chip';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { usePageTop } from '@/lib/pageTop';
import { pageEdge } from '@/lib/theme';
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
  const { trade: tradeParam, q = '', typing = '' } = useLocalSearchParams<{ trade?: string; q?: string; typing?: string }>();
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
  // The search bar on Services asks for the keyboard. This tab may already be open, where
  // `autoFocus` has had its turn, so each ask gets a new field, and the ask is then cleared.
  // Not before the tab is in front: a field made behind another tab gets no keyboard.
  const isAsked = useIsFocused() && typing === '1';
  const [asks, setAsks] = useState({ isAsked: false, count: 0 });
  if (isAsked !== asks.isAsked) setAsks({ isAsked, count: asks.count + (isAsked ? 1 : 0) });
  const page = useRef<FlatList>(null);
  const pageTop = usePageTop();
  useEffect(() => {
    if (!isAsked) return;
    // The list keeps its place between visits, which may be far below the field.
    page.current?.scrollToOffset({ offset: pageTop, animated: false });
    router.setParams({ typing: '' });
  }, [isAsked, pageTop]);
  const search = (next: string) => {
    if (next !== q) router.setParams({ q: next });
  };
  const list = useProviders({ trade, city: area.city, areas: area.areas, q }, area.isReady);
  const { data, error, refetch } = list;
  const clearSearch = () => {
    // Words not searched for yet leave `q` as it was, so clearing the route alone would keep them.
    setWords('');
    router.setParams({ trade: '', q: '', areas: '', areasIn: '' });
  };
  const openArea = () => {
    search(words.trim());
    setPickingArea(true);
  };
  const refresh = () => (area.canRetry && !area.isAll ? area.retry() : refetch());
  const isFiltered = trade !== null || q !== '';
  const chosen = trade === null ? null : (findTrade(trade)?.code ?? trade);
  const suggested = suggestedKinds(words, chosen);
  const chips = useRef<ScrollView>(null);
  // The chosen chip moves to the start. Not a `key`: that would take a screen reader off the chip it tapped.
  useEffect(() => chips.current?.scrollTo({ x: 0, animated: false }), [chosen]);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const empty = () => {
    if (error)
      return <LoadFailed error={error} title="Couldn’t load businesses" onRetry={refresh} />;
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
      <NoMatch
        title={noneListed({ trade, district: area.city === null ? '' : ` in ${area.city}`, q })}
        trade={trade ?? 'all'}
        area={area}
        onPick={(next) => router.setParams({ trade: next, q: '' })}
        onClear={isFiltered ? clearSearch : undefined}
      />
    );
  };

  const header = (
    <View>
      <ScreenHeader title="Search">
        <SearchPill
          key={asks.count}
          autoFocus={asks.count > 0}
          value={words}
          onChangeText={(next) => {
            setWords(next);
            if (next === '') search('');
          }}
          onSubmit={search}
          onBlur={() => search(words.trim())}
          placeholder="Mason, plumber, architect"
          maxLength={SEARCH_WORDS_MAX}
        />
        <ScrollView
          ref={chips}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.chips}
          contentContainerStyle={[styles.chipRow, sides]}
          accessibilityLabel="Trade"
        >
          <NeighbourhoodFilter area={area} trade={trade} q={q} />
          {searchChips(chosen).map((id) => (
            <Chip
              key={id}
              label={tradePlural(id)}
              isSelected={id === chosen}
              isOnHeader
              // No "All" is drawn: tapping the chosen trade again shows every trade.
              onPress={() => router.setParams({ trade: id === chosen ? '' : id, q: words.trim() })}
            />
          ))}
        </ScrollView>
      </ScreenHeader>
      <View style={[styles.heading, sides]}>
        {suggested.length > 0 ? (
          <RowsCard>
            {suggested.map((kind) => (
              <IconRow
                key={kind.slug}
                icon={tradeIcon(kind.slug)}
                title={kind.label}
                onPress={() => {
                  setWords('');
                  router.setParams({ trade: kind.slug, q: '' });
                }}
              />
            ))}
          </RowsCard>
        ) : null}
        {data && data.total > 0 ? (
          <View style={styles.count} accessibilityLiveRegion="polite">
            <SectionTitle
              title={directoryHeading({
                total: data.total,
                trade,
                city: areaPlace(area.city, area.areas),
                q,
              })}
            />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Search' }} />
      <WithSent interest={interest}>
        <FlatList
          ref={page}
          scrollToOverflowEnabled
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          // With nothing found, a pincode box sits low: scrolling to it must not put the keyboard away.
          keyboardDismissMode={data?.total === 0 ? 'interactive' : 'on-drag'}
          // Only for that box: with a list, the iPhone slides it up by the keyboard, search field and all.
          automaticallyAdjustKeyboardInsets={data?.total === 0}
          style={{ backgroundColor: c.surface, marginBottom: keyboard }}
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          data={data?.items ?? []}
          keyExtractor={(provider) => provider.listingCode}
          refreshControl={<PullToRefresh onRefresh={refresh} />}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item, index }) => {
            const place = trade === null ? tradeAndPlace(item) : providerPlace(item);
            return (
              <View style={[styles.item, sides]}>
                <ProviderRow provider={item} index={index} detail={place} interest={interest} />
              </View>
            );
          }}
          ListFooterComponent={
            data ? (
              <View>
                <DirectoryFooter list={list} onRetry={refresh} />
                <View style={[styles.area, sides]}>
                  <RowsCard>
                    <IconRow
                      icon="pin"
                      title={area.pincode === null ? 'Add your pincode' : 'Change your area'}
                      subtitle={areaNote({ ...area, isListed: true })}
                      onPress={openArea}
                    />
                  </RowsCard>
                  <AskUsCard />
                </View>
              </View>
            ) : null
          }
        />
        <StatusBarCover />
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
  heading: { paddingTop: 12 },
  count: { paddingVertical: 10 },
  loading: { paddingTop: 12, gap: 12 },
  item: { paddingBottom: 12 },
  area: { paddingTop: 8, gap: 12 },
});
