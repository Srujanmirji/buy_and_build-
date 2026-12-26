import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { Listing } from '@buybuild/contracts/types';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { NoneInFilter, NothingPosted } from '@/features/estate/ListingsEmptyHouses';
import { MarkClosed, MyListingRow } from '@/features/estate/MyListingRow';
import { RefreshError } from '@/features/estate/RefreshError';
import {
  askedByCode,
  asListingFilter,
  emptyFilterCopy,
  filterListings,
  LISTING_FILTERS,
} from '@/features/estate/myListings';
import { cardControls, ownListingCard } from '@/features/estate/ownListingCard';
import { useMyListingPages } from '@/features/estate/useListings';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { useReceivedRevealCounts } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';

/**
 * My listings, pushed from Manage on Sell or from Account (`my-listings`). The filter lives in the URL
 * (`/sell/listings?filter=paused`), so Back and a shared link keep it.
 * Each card offers only what the API accepts from that state.
 */
export function MyListingsPage() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter = asListingFilter(params.filter);
  const listings = useMyListingPages(userId);
  const counts = useReceivedRevealCounts(userId);
  const asked = askedByCode(counts.data);
  const shown = listings.data ? filterListings(listings.data.items, filter) : [];
  const filterName =
    LISTING_FILTERS.find((entry) => entry.id === filter)?.label.toLowerCase() ?? '';
  const isNoneInFilter =
    user !== null && listings.data !== undefined && filter !== 'all' && shown.length === 0;
  // The API gives one total, for all of them: a filter's own count is known only once every page is here.
  const isAllLoaded = listings.data !== undefined && !listings.hasNextPage;
  // "Rented" with nothing in it is where an owner comes to say that a live one has gone.
  const closable =
    filter === 'rented' ? filterListings(listings.data?.items ?? [], 'live').slice(0, 3) : [];
  // One card is drawn large: the first live home that has a photo and needs nothing.
  const largeId = shown.find(
    (listing) =>
      listing.status === 'published' &&
      listing.coverImageUrl &&
      ownListingCard(listing).primary === null,
  )?.id;

  const empty = () => {
    // Drawn under the header, over its tint.
    if (isNoneInFilter) return null;
    // Signed out, the request never runs; say why instead of loading forever.
    if (!user) {
      return (
        <ScreenState
          kind="empty"
          title="Sign in to see your listings"
          message="They live on your account, so they are the same here and on the website."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsell%2Flistings') }}
        />
      );
    }
    if (listings.isPending) {
      return (
        <View style={[styles.inset, styles.loading]}>
          <LoadingSkeleton label="Loading your listings" variant="row" />
        </View>
      );
    }
    if (listings.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load your listings"
          message={listings.error.message}
          action={{ label: 'Try again', onPress: () => void listings.refetch() }}
        />
      );
    }
    return (
      <View style={[styles.inset, styles.nothing]}>
        <NothingPosted
          onPost={(kind) => router.push(kind ? `/sell/property?kind=${kind}` : '/sell/property')}
        />
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={shown}
        keyExtractor={(listing) => listing.id}
        renderItem={({ item, index }) => (
          <View style={styles.inset}>
            {index > 0 && isTakenDown(shown[index - 1]) && !isTakenDown(item) ? (
              <View style={styles.others}>
                <SectionTitle title="Your other listings" />
              </View>
            ) : null}
            <MyListingRow
              listing={item}
              askedCount={asked(item.listingCode)}
              isLarge={item.id === largeId}
            />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'My listings', headerShown: false }} />
            <ScreenHeader
              leading="back"
              title="My listings"
              right={
                user ? (
                  <HeaderButton
                    icon="plus"
                    label="Post a property"
                    onPress={() => router.push('/sell/property')}
                  />
                ) : undefined
              }
              below={
                user && listings.data?.total !== 0 ? (
                  <View style={styles.filters} accessibilityLabel="Show listings">
                    {LISTING_FILTERS.map(({ id, label }) => (
                      <Chip
                        key={id}
                        label={
                          isAllLoaded
                            ? `${label} ${filterListings(listings.data?.items ?? [], id).length}`
                            : label
                        }
                        isSelected={id === filter}
                        onPress={() => router.setParams({ filter: id })}
                      />
                    ))}
                  </View>
                ) : undefined
              }
            />
            {isNoneInFilter ? (
              <View style={[styles.inset, styles.nothing]}>
                <NoneInFilter
                  {...emptyFilterCopy(filterName, listings.hasNextPage)}
                  isRented={filter === 'rented' && isAllLoaded}
                  onShowAll={() => router.setParams({ filter: 'all' })}
                >
                  {closable.length > 0 ? <MarkClosed listings={closable} /> : null}
                </NoneInFilter>
              </View>
            ) : null}
            {listings.error && listings.data && !listings.isFetchNextPageError ? (
              <View style={styles.inset}>
                <RefreshError
                  message={listings.error.message}
                  onRetry={() => void listings.refetch()}
                />
              </View>
            ) : null}
            {shown.length > 0 ? <View style={styles.top} /> : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          listings.data && listings.data.total > 0 ? (
            <View style={[styles.inset, styles.footer]}>
              <Text
                style={[textStyles.note, styles.showing, { color: c.muted }]}
                accessibilityLiveRegion="polite"
              >
                {isAllLoaded
                  ? `That is all ${listings.data.total === 1 ? 'you have posted' : `${listings.data.total} of your listings`}.`
                  : `Showing ${listings.data.items.length} of ${listings.data.total} listings`}
              </Text>
              {listings.isFetchNextPageError ? (
                <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
                  {listings.error?.message ?? 'Could not load more.'}
                </Text>
              ) : null}
              {listings.hasNextPage ? (
                <Button
                  label={listings.isFetchNextPageError ? 'Try again' : 'Show more'}
                  variant="secondary"
                  isLoading={listings.isFetchingNextPage}
                  onPress={() => void listings.fetchNextPage()}
                />
              ) : null}
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={listings.isRefetching || counts.isRefetching}
            onRefresh={() => {
              void listings.refetch();
              void counts.refetch();
            }}
          />
        }
      />
      <StatusBarCover />
    </View>
  );
}

const isTakenDown = (listing: Listing | undefined) =>
  listing !== undefined && cardControls(listing).tap === 'none';

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  top: { height: 12 },
  loading: { paddingTop: 12 },
  gap: { height: 12 },
  others: { marginTop: 8, marginBottom: 12 },
  nothing: { paddingTop: 16 },
  footer: { paddingTop: 16, gap: 12 },
  showing: { textAlign: 'center' },
});
