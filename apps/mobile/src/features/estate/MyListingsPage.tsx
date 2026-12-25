import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { NoneInFilter, NothingPosted } from '@/features/estate/ListingsEmptyHouses';
import { MyListingRow } from '@/features/estate/MyListingRow';
import { RefreshError } from '@/features/estate/RefreshError';
import {
  askedByCode,
  asListingFilter,
  emptyFilterCopy,
  filterListings,
  LISTING_FILTERS,
  type ListingFilter,
} from '@/features/estate/myListings';
import { ownListingCard } from '@/features/estate/ownListingCard';
import { useMyListingPages } from '@/features/estate/useListings';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { useReceivedRevealCounts } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { Segmented } from '@/features/ui/Segmented';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';

/** How far the "none here" card reaches up over the header. */
const OVERLAP = 64;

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
  const filterName = LISTING_FILTERS.find((entry) => entry.id === filter)?.label.toLowerCase() ?? '';
  const isNoneInFilter = user !== null && listings.data !== undefined && filter !== 'all' && shown.length === 0;
  // Page 2 draws one card large: the first live home that has a photo and needs nothing.
  const largeId = shown.find(
    (listing) => listing.status === 'published' && listing.coverImageUrl && ownListingCard(listing).primary === null,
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
        <NothingPosted onPost={() => router.push('/sell/property')} />
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={shown}
        keyExtractor={(listing) => listing.id}
        renderItem={({ item }) => (
          <View style={styles.inset}>
            <MyListingRow listing={item} askedCount={asked(item.listingCode)} isLarge={item.id === largeId} />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'My listings', headerShown: false }} />
            <ScreenHeader
              leading="back"
              title="My listings"
              tone="properties"
              overlap={isNoneInFilter ? OVERLAP : 0}
            >
              {user ? (
                <Segmented<ListingFilter>
                  options={LISTING_FILTERS}
                  selected={filter}
                  onSelect={(next) => router.setParams({ filter: next })}
                  accessibilityLabel="Show listings"
                />
              ) : null}
            </ScreenHeader>
            {isNoneInFilter ? (
              <View style={[styles.inset, styles.none]}>
                <NoneInFilter
                  {...emptyFilterCopy(filterName, listings.hasNextPage)}
                  onShowAll={() => router.setParams({ filter: 'all' })}
                />
              </View>
            ) : null}
            {listings.error && listings.data && !listings.isFetchNextPageError ? (
              <View style={styles.inset}>
                <RefreshError message={listings.error.message} onRetry={() => void listings.refetch()} />
              </View>
            ) : null}
            {shown.length > 0 ? <View style={styles.top} /> : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          listings.data && listings.data.total > 0 ? (
            <View style={[styles.inset, styles.footer]}>
              <Text style={[textStyles.note, styles.showing, { color: c.muted }]} accessibilityLiveRegion="polite">
                {`Showing ${listings.data.items.length} of ${listings.data.total} listings`}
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
      <StatusBarCover tone="properties" />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  top: { height: 20 },
  loading: { paddingTop: 20 },
  gap: { height: 14 },
  nothing: { paddingTop: 28 },
  none: { marginTop: -OVERLAP },
  footer: { paddingTop: 16, gap: 12 },
  showing: { textAlign: 'center' },
});
