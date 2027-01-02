import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { UnavailablePage } from '@/features/estate/detail/UnavailablePage';
import { ListingDetail } from '@/features/estate/ListingDetail';
import { ListingLoading } from '@/features/estate/ListingStates';
import { recordListingView } from '@/features/estate/estate.client';
import { isOwnerUnknown, missingView, shouldRecordView } from '@/features/estate/listingPage';
import { useRecordViewed } from '@/features/estate/recent/recentHomes';
import { useListing, useMyListings, useUnavailableListing } from '@/features/estate/useListings';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';

const PAGE_END = 24;

/**
 * One property's own page, or why there is none: still loading, no longer
 * listed, or not reached.
 */
export default function PropertyDetail() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code, contact } = useLocalSearchParams<{ code: string; contact?: string }>();
  const listing = useListing(code ?? '');
  // Kept on the phone for "Recently viewed": the code and the time, never the listing.
  useRecordViewed(listing.data?.listingCode);
  const { user } = useSession();
  // The public listing never says who posted it, so ask the viewer's own
  // listings. A failed check offers no contact until it is tried again.
  const ownCheck = useMyListings(user?.id ?? null);
  const mine = ownCheck.data;
  const own = mine?.find((entry) => entry.listingCode === code);
  const isOwn = own !== undefined;
  const isNotFound = listing.error instanceof ApiError && listing.error.status === 404;
  const stub = useUnavailableListing(code ?? '', isNotFound);
  const missing = missingView(isNotFound, stub);
  // Once per open of a live page that is not the viewer's own; never waits on, or fails, the page.
  // isOwn settles after the page does, so wait for the owner check before counting.
  // `isError` would drop while a failed check is tried again, and count the same open twice.
  const isUnknown = isOwnerUnknown(ownCheck);
  const isChecked = !user || mine !== undefined || isUnknown;
  const isCountable = shouldRecordView(listing.data, isOwn) && isChecked;
  useEffect(() => {
    if (isCountable && code) recordListingView(code);
  }, [isCountable, code]);

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      {/* The photo runs under the status bar, and every state draws its own Back. */}
      <Stack.Screen options={{ headerShown: false }} />
      {listing.data ? (
        // Keyed, so a number revealed for one home can never stand on another's page.
        <ListingDetail
          key={listing.data.listingCode}
          listing={listing.data}
          own={own}
          ownerCheck={
            isUnknown
              ? { isRetrying: ownCheck.isFetching, retry: () => void ownCheck.refetch() }
              : undefined
          }
          now={new Date()}
          isAsking={contact === '1' && isChecked}
          onAsked={() => router.setParams({ contact: undefined })}
        />
      ) : missing === 'gone' || (missing === 'stub' && stub.data) ? (
        // Taken down, paused or expired: the link was good once, so say what happened and where to go.
        <UnavailablePage stub={missing === 'stub' ? (stub.data ?? undefined) : undefined} />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + bottomInset }]}
        >
          {listing.isPending || missing === 'checking' ? (
            <ListingLoading />
          ) : (
            // A home that was taken down and a server nobody reached are different answers.
            <>
              <ScreenHeader leading="back" title="Home" />
              <ScreenState
                kind="error"
                title="Couldn't load this home"
                message="Check your connection, then try again."
                action={{
                  label: 'Try again',
                  onPress: () => {
                    void (isNotFound ? stub.refetch() : listing.refetch());
                    // It fails with the page when offline. A signed-out `refetch` would still ask.
                    if (user) void ownCheck.refetch();
                  },
                }}
              />
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1 },
});
