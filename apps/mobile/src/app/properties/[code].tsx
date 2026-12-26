import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListingDetail } from '@/features/estate/ListingDetail';
import { ListingGone, ListingLoading } from '@/features/estate/ListingStates';
import { recordListingView } from '@/features/estate/estate.client';
import { missingView, shouldRecordView, unavailableCopy } from '@/features/estate/listingPage';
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
  const { code } = useLocalSearchParams<{ code: string }>();
  const listing = useListing(code ?? '');
  // Kept on the phone for "Recently viewed": the code and the time, never the listing.
  useRecordViewed(listing.data?.listingCode);
  const { user } = useSession();
  // The public listing never says who posted it, so ask the viewer's own
  // listings. A failed check leaves contact offered, as it always was.
  const ownCheck = useMyListings(user?.id ?? null);
  const mine = ownCheck.data;
  const isOwn = mine?.some((own) => own.listingCode === code) ?? false;
  const isNotFound = listing.error instanceof ApiError && listing.error.status === 404;
  const stub = useUnavailableListing(code ?? '', isNotFound);
  const missing = missingView(isNotFound, stub);
  // Once per open of a live page that is not the viewer's own; never waits on, or fails, the page.
  // isOwn settles after the page does, so wait for the owner check before counting.
  const isChecked = !user || mine !== undefined || ownCheck.isError;
  const isCountable = shouldRecordView(listing.data, isOwn) && isChecked;
  useEffect(() => {
    if (isCountable && code) recordListingView(code);
  }, [isCountable, code]);

  const search = () => router.dismissTo('/properties');

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      {/* The photo runs under the status bar, and every state draws its own Back. */}
      <Stack.Screen options={{ headerShown: false }} />
      {listing.data ? (
        // Keyed, so a number revealed for one home can never stand on another's page.
        <ListingDetail key={listing.data.listingCode} listing={listing.data} isOwn={isOwn} now={new Date()} />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + bottomInset }]}
        >
          {listing.isPending || missing === 'checking' ? (
            <ListingLoading />
          ) : missing === 'stub' && stub.data ? (
            // Paused or expired: the link was good once, so say what happened and where to go.
            <ListingGone
              {...unavailableCopy(stub.data)}
              // The drawn headline; the sentence under it still says which home and why.
              {...(stub.data.reason === 'paused' ? { title: 'This property is no longer available' } : null)}
              kind={stub.data.reason === 'paused' ? 'paused' : 'gone'}
              onSearch={search}
            />
          ) : missing === 'gone' ? (
            <ListingGone
              kind="gone"
              title="This home is no longer listed"
              message="The owner took it down. Search has more like it."
              onSearch={search}
            />
          ) : (
            // A home that was taken down and a server nobody reached are different answers.
            <>
              <ScreenHeader leading="back" />
              <ScreenState
                kind="error"
                title="Couldn't load this home"
                message="Check your connection, then try again."
                action={{ label: 'Try again', onPress: () => void (isNotFound ? stub.refetch() : listing.refetch()) }}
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
