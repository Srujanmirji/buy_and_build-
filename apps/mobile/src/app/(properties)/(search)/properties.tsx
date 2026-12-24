import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { dealNoun, dealOf, dealSearch, resultCount } from '@/features/estate/deals';
import type { ListingPurpose } from '@/features/estate/estate.client';
import { FilterSheet } from '@/features/estate/FilterSheet';
import { filterLabels } from '@/features/estate/filterLabels';
import { ListingCardSkeleton } from '@/features/estate/ListingCardSkeleton';
import { ListingFullCard } from '@/features/estate/ListingFullCard';
import { ListingsMessage, LoadFailed } from '@/features/estate/ListingsMessage';
import { RefreshError } from '@/features/estate/RefreshError';
import { SearchHeader } from '@/features/estate/SearchHeader';
import { SortSheet } from '@/features/estate/SortSheet';
import { searchFromParam, webSearchUrl } from '@/features/estate/savedSearch';
import type { SearchFilters } from '@/features/estate/searchFilters';
import { fromRouteParams, toRouteParams } from '@/features/estate/searchRoute';
import { useListingPages } from '@/features/estate/useListings';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The first result's photo is taller than the rest. */
const FIRST_PHOTO_HEIGHT = 400;
const MESSAGE_TOP = 96;

/**
 * Search and filters, the Search tab. Browsing needs no account.
 *
 * The search lives in the route's parameters (project rule), so Back restores
 * it and it can be shared. A saved search arrives as `search`, its website
 * URL; that is read once into these parameters.
 */
export default function Search() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const params = useLocalSearchParams();
  const saved = typeof params.search === 'string' ? searchFromParam(params.search) : null;
  const { purpose, filters } = saved ?? fromRouteParams(params);

  // Swap the website URL for the app's own parameters, once, so later changes edit those.
  const searchParam = params.search;
  useEffect(() => {
    if (typeof searchParam !== 'string') return;
    const opened = searchFromParam(searchParam);
    router.setParams({ search: undefined, ...(opened ? toRouteParams(opened.purpose, opened.filters) : {}) });
  }, [searchParam]);

  const [isFiltering, setFiltering] = useState(false);
  const [isSorting, setSorting] = useState(false);
  const listings = useListingPages(purpose, filters);
  // One clock per render, so every card's "2 days ago" agrees.
  const now = new Date();
  const deal = dealOf(purpose, filters);
  const noun = dealNoun(deal);

  // Spoken, not only shown: VoiceOver does not read text that merely appears,
  // and a second failure leaves the same text on screen. Once per failure.
  const loadMoreError = `Couldn't load more ${noun}. Try again.`;
  const { isFetchNextPageError, errorUpdateCount } = listings;
  useEffect(() => {
    if (isFetchNextPageError) AccessibilityInfo.announceForAccessibility(loadMoreError);
  }, [isFetchNextPageError, errorUpdateCount, loadMoreError]);

  const total = listings.data?.total;
  const status = listings.isPending ? `Loading ${noun}` : total ? resultCount(deal, total) : '';

  const narrowedBy = [filters.q.trim() ? `“${filters.q.trim()}”` : '', ...filterLabels(purpose, filters)].filter(Boolean);
  const city = filters.city.trim();
  const emptyTitle = narrowedBy.length > 0 || city ? `No ${noun} match` : `No ${noun} here yet`;

  // Spoken once per search: the message arrives with its words already in it,
  // which a live region does not reliably read.
  const isEmpty = total === 0 && !listings.isError;
  const searchUrl = webSearchUrl(purpose, filters);
  useEffect(() => {
    if (isEmpty) AccessibilityInfo.announceForAccessibility(emptyTitle);
  }, [isEmpty, emptyTitle, searchUrl]);

  const clearFilters = () => {
    // The place stays unless it is the only thing that can be cleared.
    const fresh = dealSearch(deal, narrowedBy.length > 0 ? filters.city : '');
    show(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  const show = (nextPurpose: ListingPurpose, next: SearchFilters) =>
    router.setParams(toRouteParams(nextPurpose, next));

  return (
    <>
      <Stack.Screen options={{ title: 'Search', headerShown: false }} />
      <FlatList
        data={listings.data?.items ?? []}
        keyExtractor={(listing) => listing.listingCode}
        renderItem={({ item, index }) => (
          <View style={styles.card}>
            <ListingFullCard listing={item} now={now} photoHeight={index === 0 ? FIRST_PHOTO_HEIGHT : undefined} />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={
          <RefreshControl {...refreshColors} refreshing={listings.isRefetching} onRefresh={() => void listings.refetch()} />
        }
        ListHeaderComponent={
          <>
            <SearchHeader
              purpose={purpose}
              filters={filters}
              status={status}
              onChange={show}
              onOpenFilters={() => setFiltering(true)}
              onOpenSort={() => setSorting(true)}
            />
            {/* With no homes on screen, the message below says it instead. */}
            {listings.isRefetchError && total ? (
              <View style={styles.refreshError}>
                <RefreshError message={listings.error.message} onRetry={() => void listings.refetch()} />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          <View style={styles.card}>
            {listings.isPending ? (
              <ListingCardSkeleton label={`Loading ${noun}`} photoHeight={FIRST_PHOTO_HEIGHT} />
            ) : listings.isError ? (
              <LoadFailed
                top={MESSAGE_TOP}
                error={listings.error}
                title={`Couldn't load ${noun}`}
                message="Your filters are kept. Check your connection, then try again."
                onRetry={() => void listings.refetch()}
              />
            ) : narrowedBy.length > 0 || city ? (
              <ListingsMessage
                top={MESSAGE_TOP}
                title={emptyTitle}
                line={narrowedBy.join(' · ') || city}
                message="Fewer filters show more. Save this search above to hear when one is posted."
                action={{ label: 'Clear filters', onPress: clearFilters }}
              />
            ) : (
              <ListingsMessage
                top={MESSAGE_TOP}
                title={emptyTitle}
                message="New listings appear here as soon as they are posted."
              />
            )}
          </View>
        }
        ListFooterComponent={
          // A button, not load-on-scroll, as on Services: the count above says
          // how many there are, and the person decides whether to see more.
          listings.hasNextPage ? (
            <View style={styles.footer}>
              {isFetchNextPageError ? (
                <Text style={[textStyles.caption, styles.footerError, { color: c.danger }]}>
                  {loadMoreError}
                </Text>
              ) : null}
              <Button
                label="Load more"
                variant="secondary"
                isLoading={listings.isFetchingNextPage}
                onPress={() => void listings.fetchNextPage()}
              />
            </View>
          ) : null
        }
      />
      <StatusBarCover />

      <FilterSheet
        isVisible={isFiltering}
        purpose={purpose}
        filters={filters}
        onClose={() => setFiltering(false)}
        onApply={(next) => {
          setFiltering(false);
          show(purpose, next);
        }}
      />
      <SortSheet
        isVisible={isSorting}
        sort={filters.sort}
        onClose={() => setSorting(false)}
        onChoose={(sort) => {
          setSorting(false);
          show(purpose, { ...filters, sort });
        }}
      />
    </>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  card: { paddingHorizontal: pageEdge },
  refreshError: { paddingHorizontal: pageEdge, paddingBottom: 16 },
  gap: { height: 44 },
  footer: { gap: 8, marginTop: 44, paddingHorizontal: pageEdge },
  footerError: { textAlign: 'center' },
});
