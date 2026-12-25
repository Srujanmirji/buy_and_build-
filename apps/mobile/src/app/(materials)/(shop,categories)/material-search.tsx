import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { browseChips, orderCategories, searchChips } from '@/features/catalogue/categoryList';
import { groupByProduct, mergeOptions } from '@/features/catalogue/grouping';
import { NO_CHOICES, atPincode, choiceParams, choicesFrom, filterCount, type ShelfChoices } from '@/features/catalogue/materialFilters';
import { ResultsBar } from '@/features/catalogue/ResultsBar';
import { SearchHeader } from '@/features/catalogue/SearchHeader';
import { ShelfLead, ShelfRow, ShelfTile, type ShelfCardProps } from '@/features/catalogue/ShelfCards';
import { searchTitle, shelfLayout, type ShelfLayoutRow } from '@/features/catalogue/shelfLayout';
import { useCategories, useShelf } from '@/features/catalogue/useCatalogue';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { searchReturnPath } from '@/features/marketplace/enquiry';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { InfoPanel } from '@/features/ui/InfoPanel';
import { PlainBag } from '@/features/ui/PlainBag';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, refreshColors, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const rowKey = (row: ShelfLayoutRow) => `${row.kind}-${(row.kind === 'pair' ? row.cards[0] : row.card)?.group.id}`;
const showEverything = () => router.setParams({ q: '', category: '', ...choiceParams(NO_CHOICES) });
const showCategories = () => router.navigate('/categories');

/**
 * Every material that matches, a page at a time. The words, the category, the
 * filters and the order are in the route; the words go to the server when the
 * keyboard's search key is pressed, not on each letter.
 */
export default function MaterialSearch() {
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { pincode } = useLocation();
  // The filters' own parameters are read by `choicesFrom`.
  const params = useLocalSearchParams<{ q?: string; category?: string; typing?: string } & Record<string, string>>();
  const q = params.q ?? '';
  const category = params.category || null;
  const isSearch = q !== '';
  const choices = choicesFrom(params);
  const setChoices = (next: ShelfChoices) => router.setParams(choiceParams(next));
  const isFiltered = filterCount(atPincode(choices, pincode)) > 0;
  const shelf = useShelf({ q, category, choices });
  const categories = useCategories();
  const listed = categories.data ?? [];
  const enquiry = useEnquirySheet('/material-search');
  // Signing in from the sheet comes back to this tab, these words and these filters.
  const returnTo = searchReturnPath(useSegments(), { q, category, filters: choiceParams(choices) });
  const [isPickingPincode, setPickingPincode] = useState(false);

  // The sizes of one product are one card, as on the website.
  const cards = useMemo(() => mergeOptions(groupByProduct(shelf.data ?? [])), [shelf.data]);
  const rows = useMemo(() => shelfLayout(cards), [cards]);
  const chips = isSearch ? searchChips(listed, category) : browseChips(listed, category);
  const named = isSearch ? chips : orderCategories(listed);
  const heading = searchTitle({ q, category: named.find((each) => each.slug === category)?.name ?? null, pincode });
  const sides = { marginLeft: pageEdge + insets.left, marginRight: pageEdge + insets.right };

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const empty = () => {
    if (shelf.isPending) {
      return (
        <View style={sides}>
          <ResultsLoading isSearch={isSearch} />
        </View>
      );
    }
    if (shelf.error) return <LoadProblem error={shelf.error} title="Couldn’t load materials" onRetry={() => void shelf.refetch()} />;
    if (isFiltered) {
      return (
        <ScreenState
          kind="empty"
          tone="materials"
          icon="filter"
          title="Nothing matches"
          message="No product matches these filters."
          action={{ label: 'Clear filters', onPress: () => setChoices({ ...NO_CHOICES, sort: choices.sort }) }}
        />
      );
    }
    return q || category ? (
      <View style={styles.noMatch}>
        <ScreenState
          kind="empty"
          tone="materials"
          icon="search"
          title="Nothing matches"
          message="Try fewer words, or another category."
          art={<BagsOnGround />}
          action={{ label: 'Show everything', onPress: showEverything }}
        />
      </View>
    ) : (
      <ScreenState
        kind="empty"
        tone="materials"
        title="Nothing here yet"
        message="No materials are listed yet. Pull down to check again."
      />
    );
  };

  const footer = () => {
    if (shelf.isFetchingNextPage) return <ActivityIndicator color={c.muted} accessibilityLabel="Loading more materials" />;
    if (shelf.isFetchNextPageError) {
      return (
        <View style={sides}>
          <RefreshError message={shelf.error.message} onRetry={loadMore} />
        </View>
      );
    }
    // A page can be all sizes of a card already shown. The list then grows by
    // nothing and never asks again by itself, so there is always a button too.
    return shelf.hasNextPage ? (
      <View style={sides}>
        <Button label="Show more" variant="quiet" onPress={loadMore} />
      </View>
    ) : null;
  };

  const shared = { pincode, isSearch, onEnquire: enquiry.enquire };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        data={rows}
        keyExtractor={rowKey}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={shelf.isRefetching && !shelf.isFetchingNextPage}
            onRefresh={() => void shelf.refetch()}
          />
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (shelf.hasNextPage && !shelf.isFetchingNextPage && !shelf.isFetchNextPageError) loadMore();
        }}
        ListHeaderComponentStyle={styles.header}
        ListHeaderComponent={
          <>
            <SearchHeader
              q={q}
              autoFocus={params.typing === '1' && q === ''}
              onSearch={(words) => router.setParams({ q: words, typing: '' })}
              {...heading}
              chips={chips}
              category={category}
              // A type or a brand belongs to the category it was ticked in.
              onCategory={(slug) => router.setParams({ category: slug, subcategory: '', brand: '' })}
              isSearch={isSearch}
            />
            <View style={sides}>
              {pincode === null ? (
                <View style={styles.pincode}>
                  <InfoPanel tone="materials" title="Set your pincode" message="To see the sellers near you and their prices.">
                    <Button label="Set pincode" variant="secondary" onPress={() => setPickingPincode(true)} />
                  </InfoPanel>
                </View>
              ) : null}
              <View style={styles.results}>
                <ResultsBar
                  q={q}
                  category={category}
                  name={named.find((each) => each.slug === category)?.name ?? (q || 'Materials')}
                  choices={choices}
                  onChange={setChoices}
                  onSetPincode={() => setPickingPincode(true)}
                />
              </View>
              {shelf.isRefetchError && cards.length > 0 ? (
                <RefreshError message={shelf.error.message} onRetry={() => void shelf.refetch()} />
              ) : null}
            </View>
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        renderItem={({ item }) => (
          <View style={sides}>
            <Result row={item} {...shared} />
          </View>
        )}
      />
      <StatusBarCover tone="materials" />
      <EnquireSheet {...enquiry.sheet} returnTo={returnTo} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </>
  );
}

function Result({ row, ...shared }: Omit<ShelfCardProps, 'card'> & { row: ShelfLayoutRow }) {
  if (row.kind === 'lead') return <ShelfLead card={row.card} {...shared} />;
  if (row.kind === 'row') return <ShelfRow card={row.card} {...shared} onMore={showCategories} />;
  return (
    <View style={styles.pair}>
      {row.cards.map((card) => (
        <ShelfTile key={card.group.id} card={card} {...shared} />
      ))}
      {row.cards.length === 1 ? <View style={styles.half} /> : null}
    </View>
  );
}

/** Still blocks shaped like the results to come: one large card, then a pair. */
function ResultsLoading({ isSearch }: { isSearch: boolean }) {
  const c = useColors();
  const grey = { backgroundColor: c.surface };
  return (
    <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityLabel="Loading materials">
      <View style={[styles.block, grey, { height: (isSearch ? 236 : 322) * scale }]} />
      <View style={styles.pair}>
        <View style={[styles.block, styles.tileBlock, grey]} />
        <View style={[styles.block, styles.tileBlock, grey]} />
      </View>
    </View>
  );
}

/** Three plain bags on a navy line, out to the walls of the house, the middle one in front. */
function BagsOnGround() {
  const c = useColors();
  return (
    <View style={styles.art}>
      {/* Clipped at the line: the bags stand a little below it, as drawn. */}
      <View style={styles.sunk}>
        <View style={styles.bags}>
          <PlainBag width={108 * scale} />
          <View style={styles.front}>
            <PlainBag width={126 * scale} />
          </View>
          <PlainBag width={108 * scale} />
        </View>
      </View>
      <View style={[styles.ground, { backgroundColor: c.ink }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: 12 },
  // The list's own gap makes this 20.
  header: { marginBottom: 8 },
  pincode: { marginTop: 20 },
  results: { marginTop: 16 },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  loading: { gap: 12 },
  block: { borderRadius: radius.card, borderCurve: 'continuous' },
  tileBlock: { flex: 1, height: 320 * scale },
  // The house sits 30 under the header, as drawn; the state box pads more than that itself.
  noMatch: { marginTop: -14 },
  art: { alignSelf: 'stretch', marginHorizontal: -24, marginBottom: -16 },
  sunk: { overflow: 'hidden' },
  bags: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', marginBottom: -14 * scale },
  front: { zIndex: 1, marginHorizontal: -11 * scale },
  ground: { height: 3 },
});
