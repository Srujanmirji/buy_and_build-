import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListingDetail } from '@/features/estate/ListingDetail';
import { recordListingView } from '@/features/estate/estate.client';
import { missingView, shouldRecordView, unavailableCopy } from '@/features/estate/listingPage';
import { useListing, useMyListings, useUnavailableListing } from '@/features/estate/useListings';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';

const PAGE_END = 24;

/**
 * One property's own page (screen 5). The photo runs under the status bar, so
 * the stack's header is off and the page draws its own back, share and save.
 */
export default function PropertyDetail() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code } = useLocalSearchParams<{ code: string }>();
  const listing = useListing(code ?? '');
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

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
    >
      {/* No header over the photo; while loading or on an error, the system header keeps Back. */}
      <Stack.Screen options={{ headerShown: !listing.data, title: listing.data?.city ?? '' }} />
      {listing.isPending ? (
        <View style={styles.state}>
          <LoadingSkeleton label="Loading this home" variant="full" count={1} />
        </View>
      ) : listing.data ? (
        <ListingDetail listing={listing.data} isOwn={isOwn} now={new Date()} />
      ) : missing === 'checking' ? (
        <View style={styles.state}>
          <LoadingSkeleton label="Loading this home" variant="full" count={1} />
        </View>
      ) : missing === 'stub' && stub.data ? (
        // Paused or expired: the link was good once, so say what happened and where to go.
        <ScreenState
          kind="empty"
          title={unavailableCopy(stub.data).title}
          message={unavailableCopy(stub.data).message}
          action={{ label: 'Search homes', onPress: () => router.dismissTo('/properties') }}
        />
      ) : (
        // A home that was taken down and a server nobody reached are different answers.
        <ScreenState
          kind={missing === 'gone' ? 'empty' : 'error'}
          title={missing === 'gone' ? 'This home is no longer listed' : "Couldn't load this home"}
          message={missing === 'gone' ? 'The owner took it down. Search has more like it.' : 'Check your connection, then try again.'}
          action={
            missing === 'gone'
              ? undefined
              : { label: 'Try again', onPress: () => void (isNotFound ? stub.refetch() : listing.refetch()) }
          }
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  state: { padding: 16 },
});
