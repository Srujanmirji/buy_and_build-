import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, FlatList, StyleSheet, Text, View } from 'react-native';
import { dealOf, dealSearch } from '@/features/estate/deals';
import type { ListingPurpose } from '@/features/estate/estate.client';
import { FilterSheet } from '@/features/estate/FilterSheet';
import { ListingCardSkeleton } from '@/features/estate/ListingCardSkeleton';
import { ListingsMessage } from '@/features/estate/ListingsMessage';
import { NoResults } from '@/features/estate/NoResults';
import { NoteCard } from '@/features/estate/NoteCard';
import { RefreshError } from '@/features/estate/RefreshError';
import { ListingRowCard } from '@/features/estate/ListingRowCard';
import { SearchError } from '@/features/estate/SearchError';
import {
  AppliedFilters,
  CommercialPicks,
  SearchHeader,
  SearchSummary,
} from '@/features/estate/SearchHeader';
import { SORT_LABELS, SortSheet } from '@/features/estate/SortSheet';
import { searchFromParam, webSearchUrl } from '@/features/estate/savedSearch';
import { offeredFilters, type SearchFilters } from '@/features/estate/searchFilters';
import { countWords, foundNoun, keptFilters } from '@/features/estate/searchResults';
import { fromRouteParams, toRouteParams } from '@/features/estate/searchRoute';
import { useListingPages, useListings } from '@/features/estate/useListings';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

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
    router.setParams({
      search: undefined,
      ...(opened ? toRouteParams(opened.purpose, opened.filters) : {}),
    });
  }, [searchParam]);

  const [isFiltering, setFiltering] = useState(false);
  const [isSorting, setSorting] = useState(false);
  const listings = useListingPages(purpose, filters);
  const { isScrolled, scrolling } = useScrolled();
  // One clock per render, so every card's "2 days ago" agrees.
  const now = new Date();
  const deal = dealOf(purpose, filters);
  const noun = foundNoun(deal);

  // Spoken, not only shown: VoiceOver does not read text that merely appears,
  // and a second failure leaves the same text on screen. Once per failure.
  const loadMoreError = `Couldn’t load more ${noun}. Try again.`;
  const { isFetchNextPageError, errorUpdateCount } = listings;
  useEffect(() => {
    if (isFetchNextPageError) AccessibilityInfo.announceForAccessibility(loadMoreError);
  }, [isFetchNextPageError, errorUpdateCount, loadMoreError]);

  const total = listings.data?.total;
  // Short, so it never takes a second line; the skeleton says what is loading.
  const status = listings.isPending
    ? 'Loading…'
    : total === undefined
      ? ''
      : countWords(deal, total);
  const isFailed = listings.isError && !total;

  const narrowedBy = keptFilters(purpose, filters);
  const city = filters.city.trim();
  // The no-break space keeps the last word of the noun with "match", as the board breaks it.
  const emptyTitle =
    narrowedBy.length > 0 || city ? `No ${noun}\u00A0match` : `No ${noun} here yet`;

  // Spoken once per search: the message arrives with its words already in it,
  // which a live region does not reliably read.
  const isEmpty = total === 0 && !listings.isError;
  const searchUrl = webSearchUrl(purpose, filters);

  // Nothing for sale (or for rent) here at all, or nothing for the typed words:
  // offer the other, when it has some.
  const typed = filters.q.trim();
  const otherDeal = deal === 'buy' ? 'rent' : 'buy';
  const other = dealSearch(otherDeal, filters.city, typed);
  const isOtherAsked =
    isEmpty && (narrowedBy.length === 0 || typed !== '') && (deal === 'buy' || deal === 'rent');
  const others = useListings(other.purpose, other.filters, isOtherAsked);
  const otherTotal = others.data?.total ?? 0;
  const refresh = () => Promise.all([listings.refetch(), isOtherAsked && others.refetch()]);
  useEffect(() => {
    if (isEmpty) AccessibilityInfo.announceForAccessibility(emptyTitle);
  }, [isEmpty, emptyTitle, searchUrl]);

  const clearFilters = () => {
    // The place stays unless it is the only thing that can be cleared.
    const fresh = dealSearch(deal, narrowedBy.length > 0 ? filters.city : '');
    show(fresh.purpose, { ...fresh.filters, sort: filters.sort });
  };

  const showOther = () => show(other.purpose, { ...other.filters, sort: filters.sort });

  const show = (nextPurpose: ListingPurpose, next: SearchFilters) =>
    router.setParams(toRouteParams(nextPurpose, next));

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ title: 'Search', headerShown: false }} />
      <FlatList
        {...scrolling}
        data={listings.data?.items ?? []}
        keyExtractor={(listing) => listing.listingCode}
        renderItem={({ item, index }) => (
          <View style={styles.card}>
            <ListingRowCard listing={item} now={now} isFirst={index === 0} />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={<PullToRefresh onRefresh={refresh} />}
        ListHeaderComponent={
          <>
            <SearchHeader
              purpose={purpose}
              filters={filters}
              onChange={show}
              onOpenFilters={() => setFiltering(true)}
            />
            <CommercialPicks purpose={purpose} filters={filters} onChange={show} />
            <AppliedFilters purpose={purpose} filters={filters} onChange={show} />
            {/* A failed or empty search has nothing to count or order. */}
            {isFailed || isEmpty ? (
              <View style={styles.gap} />
            ) : (
              <SearchSummary
                purpose={purpose}
                filters={filters}
                status={status}
                onOpenSort={() => setSorting(true)}
              />
            )}
            {/* With no homes on screen, the message below says it instead. */}
            {listings.isRefetchError && total ? (
              <View style={styles.refreshError}>
                <RefreshError
                  message={listings.error.message}
                  onRetry={() => void listings.refetch()}
                />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          <View style={styles.card}>
            {/* With more to come, all that has loaded is from people they blocked: the next page is on its way. */}
            {listings.isPending ||
            (listings.hasNextPage && !listings.isError) ||
            others.isLoading ? (
              <ListingCardSkeleton label={`Loading ${noun}`} />
            ) : listings.isError ? (
              <SearchError
                error={listings.error}
                title={`Couldn’t load ${noun}`}
                kept={[city, ...narrowedBy, SORT_LABELS[filters.sort]].filter(Boolean)}
                onRetry={() => void listings.refetch()}
              />
            ) : isOtherAsked && otherTotal > 0 && !typed ? (
              <ListingsMessage
                top={0}
                icon="search"
                title={emptyTitle}
                line={city || undefined}
                message={`You can see ${countWords(otherDeal, otherTotal)} instead.`}
                action={{
                  label: `See ${foundNoun(otherDeal)}`,
                  onPress: showOther,
                }}
              />
            ) : narrowedBy.length > 0 || city ? (
              <NoResults
                // A new search starts without the last one's "Saved".
                key={searchUrl}
                title={emptyTitle}
                purpose={purpose}
                filters={filters}
                onChange={(next) => show(purpose, next)}
                onClear={clearFilters}
                elsewhere={
                  isOtherAsked && otherTotal > 0
                    ? {
                        title: `See ${countWords(otherDeal, otherTotal)}`,
                        note: 'With the same words',
                        onShow: showOther,
                      }
                    : undefined
                }
              />
            ) : (
              <ListingsMessage
                top={0}
                icon="home"
                title={emptyTitle}
                message="New listings appear here as soon as they are posted."
              />
            )}
          </View>
        }
        ListFooterComponent={
          // A button, not load-on-scroll, as on Services: the count above says
          // how many there are, and the person decides whether to see more.
          total ? (
            <View style={styles.footer}>
              {purpose === 'rent' ? (
                <NoteCard
                  icon="rupee"
                  title="Visit before you pay"
                  message="Never send a deposit for a place you have not seen."
                />
              ) : null}
              {isFetchNextPageError ? (
                <Text style={[textStyles.caption, styles.footerError, { color: c.danger }]}>
                  {loadMoreError}
                </Text>
              ) : null}
              {listings.hasNextPage ? (
                <Button
                  label="Show more"
                  variant="secondary"
                  isLoading={listings.isFetchingNextPage}
                  onPress={() => void listings.fetchNextPage()}
                />
              ) : null}
              <Text style={[textStyles.note, styles.footerError, { color: c.muted }]}>
                {`${listings.data?.items.length ?? 0} of ${total}`}
              </Text>
            </View>
          ) : null
        }
      />
      <StatusBarCover isShown={isScrolled} />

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
        hasArea={offeredFilters(purpose, filters).isMeasured}
        onClose={() => setSorting(false)}
        onChoose={(sort) => {
          setSorting(false);
          show(purpose, { ...filters, sort });
        }}
      />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  card: { paddingHorizontal: pageEdge },
  refreshError: { paddingHorizontal: pageEdge, paddingBottom: 16 },
  gap: { height: 12 },
  footer: { gap: 8, marginTop: 12, paddingHorizontal: pageEdge },
  footerError: { textAlign: 'center' },
});
