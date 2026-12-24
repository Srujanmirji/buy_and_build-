import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dealNoun, dealOf, dealSearch } from '@/features/estate/deals';
import type { ListingPurpose } from '@/features/estate/estate.client';
import { FilterSheet } from '@/features/estate/FilterSheet';
import { ListingFullCard } from '@/features/estate/ListingFullCard';
import { SearchHeader } from '@/features/estate/SearchHeader';
import { SortSheet } from '@/features/estate/SortSheet';
import { searchFromParam } from '@/features/estate/savedSearch';
import { activeFilterCount, type SearchFilters } from '@/features/estate/searchFilters';
import { fromRouteParams, toRouteParams } from '@/features/estate/searchRoute';
import { useListingPages } from '@/features/estate/useListings';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { textStyles, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * Search and filters (screen 3), the Search tab. Browsing needs no account.
 *
 * The search lives in the route's parameters (project rule), so Back restores
 * it and it can be shared. A saved search arrives as `search`, its website
 * URL; that is read once into these parameters.
 */
export default function Search() {
  const c = useColors();
  const insets = useSafeAreaInsets();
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

  const show = (nextPurpose: ListingPurpose, next: SearchFilters) =>
    router.setParams(toRouteParams(nextPurpose, next));

  return (
    <>
      <Stack.Screen options={{ title: 'Search', headerShown: false }} />
      <FlatList
        data={listings.data?.items ?? []}
        keyExtractor={(listing) => listing.listingCode}
        renderItem={({ item }) => <ListingFullCard listing={item} now={now} />}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        // No header here: iOS insets the list below the status bar itself, Android doesn't.
        style={{ backgroundColor: c.page, marginTop: process.env.EXPO_OS === 'android' ? insets.top : 0 }}
        contentContainerStyle={styles.page}
        refreshControl={
          <RefreshControl {...refreshColors} refreshing={listings.isRefetching} onRefresh={() => void listings.refetch()} />
        }
        ListHeaderComponent={
          <SearchHeader
            purpose={purpose}
            filters={filters}
            total={listings.data?.total}
            onChange={show}
            onOpenFilters={() => setFiltering(true)}
            onOpenSort={() => setSorting(true)}
          />
        }
        ListEmptyComponent={
          listings.isPending ? (
            <LoadingSkeleton label={`Loading ${noun}`} variant="full" count={2} />
          ) : listings.isError ? (
            <ScreenState
              kind="error"
              title={`Couldn't load ${noun}`}
              message="Your filters are kept. Check your connection, then try again."
              action={{ label: 'Try again', onPress: () => void listings.refetch() }}
            />
          ) : activeFilterCount(filters) > 0 ? (
            <ScreenState
              kind="empty"
              title={`No ${noun} match`}
              message="Fewer filters show more. Save this search above to hear when one is posted."
              action={{
                label: 'Clear filters',
                onPress: () => {
                  const fresh = dealSearch(deal, filters.city, '');
                  show(fresh.purpose, { ...fresh.filters, sort: filters.sort });
                },
              }}
            />
          ) : (
            <ScreenState
              kind="empty"
              title={`No ${noun} here yet`}
              message="New listings appear here as soon as they are posted."
            />
          )
        }
        ListFooterComponent={
          // A button, not load-on-scroll, as on Services: the count above says
          // how many there are, and the person decides whether to see more.
          listings.hasNextPage ? (
            <View style={styles.footer}>
              {isFetchNextPageError ? (
                <Text style={[textStyles.footnote, styles.footerError, { color: c.error }]}>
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

const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 16, flexGrow: 1 },
  footer: { gap: 8 },
  footerError: { textAlign: 'center' },
});
