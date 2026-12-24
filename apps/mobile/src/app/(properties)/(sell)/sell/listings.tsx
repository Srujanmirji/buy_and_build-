import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MyListingRow } from '@/features/estate/MyListingRow';
import { RefreshError } from '@/features/estate/RefreshError';
import { askedByCode, asListingFilter, emptyFilterCopy, filterListings, LISTING_FILTERS, type ListingFilter } from '@/features/estate/myListings';
import { useMyListingPages } from '@/features/estate/useListings';
import { useReceivedRevealCounts } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { Segmented } from '@/features/ui/Segmented';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { textStyles, refreshColors } from '@/lib/theme';

/**
 * My listings (screen 10), pushed from Manage on Sell. The filter lives in
 * the URL (`/sell/listings?filter=paused`), so Back and a shared link keep it.
 * Each row's ⋯ menu offers only what the API accepts from that state.
 */
export default function MyListings() {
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

  const empty = () => {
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
    if (listings.isPending) return <LoadingSkeleton label="Loading your listings" variant="row" />;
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
    if (filter !== 'all') {
      return (
        <ScreenState
          kind="empty"
          {...emptyFilterCopy(filterName, listings.hasNextPage)}
          action={{ label: 'Show all', onPress: () => router.setParams({ filter: 'all' }) }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        title="Nothing posted yet"
        message="Post a property and it shows here, with how many people asked about it."
        action={{ label: 'Post a property', onPress: () => router.push('/sell/property') }}
      />
    );
  };

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
      data={shown}
      keyExtractor={(listing) => listing.id}
      renderItem={({ item }) => <MyListingRow listing={item} askedCount={asked(item.listingCode)} hasMenu />}
      ItemSeparatorComponent={Gap}
      ListHeaderComponent={
        <View style={styles.header}>
          <Stack.Screen options={{ title: 'My listings' }} />
          <Segmented<ListingFilter>
            options={LISTING_FILTERS}
            selected={filter}
            onSelect={(next) => router.setParams({ filter: next })}
            accessibilityLabel="Show listings"
          />
          {listings.error && listings.data && !listings.isFetchNextPageError ? (
            <RefreshError message={listings.error.message} onRetry={() => void listings.refetch()} />
          ) : null}
        </View>
      }
      ListEmptyComponent={empty}
      ListFooterComponent={
        listings.data && listings.data.total > 0 ? (
          <View style={styles.footer}>
            <Text style={[textStyles.footnote, { color: c.muted }]} accessibilityLiveRegion="polite">
              {`Showing ${listings.data.items.length} of ${listings.data.total} listings`}
            </Text>
            {listings.isFetchNextPageError ? (
              <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert">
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
        <RefreshControl {...refreshColors}
          refreshing={listings.isRefetching || counts.isRefetching}
          onRefresh={() => {
            void listings.refetch();
            void counts.refetch();
          }}
        />
      }
    />
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  header: { marginBottom: 16 },
  gap: { height: 12 },
  footer: { paddingTop: 16, gap: 10 },
});
