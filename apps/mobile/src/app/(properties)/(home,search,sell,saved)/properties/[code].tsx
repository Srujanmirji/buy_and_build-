import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListingDetail } from '@/features/estate/ListingDetail';
import { useListing, useMyListings } from '@/features/estate/useListings';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';

/**
 * One property's own page (screen 5). The photo runs under the status bar, so
 * the stack's header is off and the page draws its own back, share and save.
 */
export default function PropertyDetail() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code: string }>();
  const listing = useListing(code ?? '');
  const { user } = useSession();
  // The public listing never says who posted it, so ask the viewer's own
  // listings. A failed check leaves contact offered, as it always was.
  const { data: mine } = useMyListings(user?.id ?? null);
  const isOwn = mine?.some((own) => own.listingCode === code) ?? false;
  const isGone = listing.error instanceof ApiError && listing.error.status === 404;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
    >
      {/* No header over the photo; while loading or on an error, the system header keeps Back. */}
      <Stack.Screen options={{ headerShown: !listing.data, title: listing.data?.city ?? '' }} />
      {listing.isPending ? (
        <View style={styles.state}>
          <LoadingSkeleton label="Loading this home" variant="full" count={1} />
        </View>
      ) : listing.data ? (
        <ListingDetail listing={listing.data} isOwn={isOwn} now={new Date()} />
      ) : (
        // A home that was taken down and a server nobody reached are different answers.
        <ScreenState
          kind={isGone ? 'empty' : 'error'}
          title={isGone ? 'This home is no longer listed' : "Couldn't load this home"}
          message={isGone ? 'The owner took it down. Search has more like it.' : 'Check your connection, then try again.'}
          action={isGone ? undefined : { label: 'Try again', onPress: () => void listing.refetch() }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 24, flexGrow: 1 },
  state: { padding: 16 },
});
