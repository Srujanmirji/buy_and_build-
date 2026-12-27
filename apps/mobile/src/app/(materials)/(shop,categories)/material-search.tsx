import { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { browseChips, orderCategories, searchChips } from '@/features/catalogue/categoryList';
import { groupByProduct, mergeOptions } from '@/features/catalogue/grouping';
import {
  NO_CHOICES,
  atPincode,
  bagName,
  choiceParams,
  choicesFrom,
  filterCount,
  productCount,
  type ShelfChoices,
} from '@/features/catalogue/materialFilters';
import { ResultsBar } from '@/features/catalogue/ResultsBar';
import { GroupHeader, SearchHeader } from '@/features/catalogue/SearchHeader';
import { ShelfTile, ShelfWide, type ShelfCardProps } from '@/features/catalogue/ShelfCards';
import {
  searchTitle,
  shelfLayout,
  singleWords,
  type ShelfLayoutRow,
} from '@/features/catalogue/shelfLayout';
import {
  useCategories,
  useFacets,
  useShelf,
  useShelfCount,
} from '@/features/catalogue/useCatalogue';
import { TintCard } from '@/features/catalogue/TintCard';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { searchReturnPath } from '@/features/marketplace/enquiry';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, refreshColors, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const rowKey = (row: ShelfLayoutRow) =>
  `${row.kind}-${(row.kind === 'pair' ? row.cards[0] : row.card)?.group.id}`;
const showEverything = () => router.setParams({ q: '', category: '', ...choiceParams(NO_CHOICES) });
const showCategories = () => router.navigate('/categories');
const ask = { label: 'Ask', onPress: () => router.push('/shops') };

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
  const params = useLocalSearchParams<
    { q?: string; category?: string; typing?: string } & Record<string, string>
  >();
  const q = params.q ?? '';
  const category = params.category || null;
  const isSearch = q !== '';
  const choices = choicesFrom(params);
  const setChoices = (next: ShelfChoices) => router.setParams(choiceParams(next));
  const isFiltered = filterCount(atPincode(choices, pincode)) > 0;
  const shelf = useShelf({ q, category, choices });
  const categories = useCategories();
  const listed = categories.data ?? [];
  const { data: count } = useShelfCount({ q, category, choices });
  const enquiry = useEnquirySheet('/material-search');
  const segments = useSegments();
  // Signing in from the sheet comes back to this tab, these words and these filters.
  const returnTo = searchReturnPath(segments, { q, category, filters: choiceParams(choices) });
  const [isPickingPincode, setPickingPincode] = useState(false);

  // The sizes of one product are one card, as on the website.
  const cards = useMemo(() => mergeOptions(groupByProduct(shelf.data ?? [])), [shelf.data]);
  const rows = useMemo(() => shelfLayout(cards), [cards]);
  // A group opened from Groups or Home has its own page. Its search button turns it into the search page, still in that group.
  const isGroup =
    category !== null &&
    !isSearch &&
    params.typing !== '1' &&
    !(segments as string[]).includes('(find)');
  // The group's bar shows the count but does not say it when a type or a filter changes it.
  useEffect(() => {
    if (isGroup && count !== undefined)
      AccessibilityInfo.announceForAccessibility(productCount(count));
  }, [isGroup, count]);
  const facets = useFacets({ q, category, choices }, isGroup);
  const types = (
    facets.data?.categories.find((each) => each.slug === category)?.subcategories ?? []
  ).map(({ slug, name, subcategories }) => ({
    slug,
    subcategories,
    name: category === 'cement' ? bagName(name) : name,
  }));
  const chips = isSearch ? searchChips(listed, category) : browseChips(listed, category);
  const named = isSearch ? chips : orderCategories(listed);
  const heading = searchTitle({
    q,
    category: named.find((each) => each.slug === category)?.name ?? null,
    pincode,
  });
  const sides = { marginLeft: pageEdge + insets.left, marginRight: pageEdge + insets.right };

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const canAskShops = pincode !== null && !MATERIALS_ORDERING;
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const empty = () => {
    if (shelf.isPending) {
      return (
        <View style={sides}>
          <ResultsLoading />
        </View>
      );
    }
    if (shelf.error)
      return (
        <LoadProblem
          error={shelf.error}
          title="Couldn’t load materials"
          onRetry={() => void shelf.refetch()}
        />
      );
    if (isFiltered) {
      return (
        <ScreenState
          kind="empty"
          icon="filter"
          title="Nothing matches"
          message="No product matches these filters."
          action={{
            label: 'Clear filters',
            onPress: () => setChoices({ ...NO_CHOICES, sort: choices.sort }),
          }}
        />
      );
    }
    const words = singleWords(q);
    return q || category ? (
      <View style={[styles.noMatch, sides]}>
        <ScreenState
          kind="empty"
          icon="search"
          title={q ? 'No match for those words' : 'Nothing matches'}
          message="Fewer words often work better. Or try another group."
          action={{ label: 'Show everything', onPress: showEverything }}
          secondaryAction={{ label: 'See all groups', onPress: showCategories }}
        />
        {words.length > 1 ? (
          <OverlapCard>
            <SectionTitle title="Try one of these" variant="heading" />
            <View style={styles.words}>
              {words.map((word) => (
                <Chip
                  key={word}
                  label={word}
                  accessibilityLabel={`Search for ${word}`}
                  isSelected={false}
                  onPress={() => router.setParams({ q: word })}
                />
              ))}
            </View>
          </OverlapCard>
        ) : null}
        {canAskShops ? (
          <TintCard
            icon="shop"
            title="Shops can get other things"
            detail="Say what you need. They call you."
            action={ask}
          />
        ) : null}
      </View>
    ) : (
      <ScreenState
        kind="empty"
        title="Nothing here yet"
        message="No materials are listed yet. Pull down to check again."
      />
    );
  };

  const footer = () => {
    if (shelf.isFetchingNextPage)
      return <ActivityIndicator color={c.muted} accessibilityLabel="Loading more materials" />;
    if (shelf.isFetchNextPageError) {
      return (
        <View style={sides}>
          <RefreshError message={shelf.error.message} onRetry={loadMore} />
        </View>
      );
    }
    // A page can be all sizes of a card already shown. The list then grows by
    // nothing and never asks again by itself, so there is always a button too.
    if (cards.length === 0) return null;
    return (
      <View style={[styles.footer, sides]}>
        {isSearch && canAskShops ? (
          <TintCard
            icon="info"
            title="How much do you need?"
            detail="A shop can work it out with you."
            action={ask}
          />
        ) : null}
        {shelf.hasNextPage ? (
          <>
            <Button label="Show more" variant="secondary" onPress={loadMore} />
            {count === undefined ? null : (
              <Text style={[textStyles.note, styles.shown, { color: c.muted }]}>
                {cards.length} of {productCount(count)}
              </Text>
            )}
          </>
        ) : null}
      </View>
    );
  };

  const shared = { pincode, onEnquire: enquiry.enquire };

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
          if (shelf.hasNextPage && !shelf.isFetchingNextPage && !shelf.isFetchNextPageError)
            loadMore();
        }}
        ListHeaderComponentStyle={styles.header}
        ListHeaderComponent={
          <>
            {isGroup ? (
              <GroupHeader
                name={heading.title}
                note={[
                  count === undefined ? 'Products' : productCount(count),
                  pincode ? `near ${pincode}` : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                types={types}
                chosen={choices.types}
                onTypes={(slugs) => setChoices({ ...choices, types: slugs })}
                onSearch={() => router.setParams({ typing: '1' })}
              />
            ) : (
              <SearchHeader
                q={q}
                autoFocus={params.typing === '1' && q === ''}
                onSearch={(words) => router.setParams({ q: words, typing: '' })}
                chips={chips}
                category={category}
                // A type or a brand belongs to the category it was ticked in.
                onCategory={(slug) =>
                  router.setParams({ category: slug, subcategory: '', brand: '' })
                }
              />
            )}
            <View style={sides}>
              {pincode === null ? (
                <View style={styles.pincode}>
                  <TintCard
                    icon="pin"
                    title="Set your pincode"
                    detail="To see the shops near you and their prices."
                    action={{ label: 'Set pincode', onPress: () => setPickingPincode(true) }}
                  />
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
              {isGroup ? null : (
                <>
                  <Text
                    accessibilityRole="header"
                    style={[textStyles.titleSmall, styles.title, { color: c.ink }]}
                  >
                    {heading.title}
                  </Text>
                  <Text
                    style={[textStyles.note, { color: c.muted }]}
                    accessibilityLiveRegion="polite"
                  >
                    {[count === undefined ? '' : productCount(count), heading.subtitle]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                </>
              )}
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
      <StatusBarCover />
      <EnquireSheet {...enquiry.sheet} returnTo={returnTo} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </>
  );
}

function Result({ row, ...shared }: Omit<ShelfCardProps, 'card'> & { row: ShelfLayoutRow }) {
  if (row.kind !== 'pair') return <ShelfWide card={row.card} {...shared} />;
  return (
    <View style={styles.pair}>
      {row.cards.map((card) => (
        <ShelfTile key={card.group.id} card={card} {...shared} />
      ))}
      {row.cards.length === 1 ? <View style={styles.half} /> : null}
    </View>
  );
}

/** Still blocks shaped like the results to come: one wide card, then a pair. */
function ResultsLoading() {
  const c = useColors();
  const grey = { backgroundColor: c.raised };
  return (
    <View
      style={styles.loading}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading materials"
    >
      <View style={[styles.block, grey, { height: 160 * scale }]} />
      <View style={styles.pair}>
        <View style={[styles.block, styles.tileBlock, grey]} />
        <View style={[styles.block, styles.tileBlock, grey]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: 10 },
  // The list's own gap makes this 14.
  header: { marginBottom: 4 },
  pincode: { marginTop: 12 },
  results: { marginTop: 12 },
  title: { marginTop: 16 },
  pair: { flexDirection: 'row', gap: 10 },
  // As wide as a tile, whose padding counts.
  half: { flex: 1, padding: 8 },
  loading: { gap: 10 },
  block: { borderRadius: radius.card, borderCurve: 'continuous' },
  tileBlock: { flex: 1, height: 290 * scale },
  noMatch: { gap: 12 },
  words: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { gap: 12, marginTop: 4 },
  shown: { textAlign: 'center' },
});
