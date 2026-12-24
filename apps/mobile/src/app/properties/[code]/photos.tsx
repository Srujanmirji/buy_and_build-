import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardTitle } from '@/features/estate/listingCard';
import { mediaUrls } from '@/features/estate/listingPage';
import { useListing } from '@/features/estate/useListings';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PhotoMosaic } from '@/features/ui/PhotoMosaic';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { API_BASE_URL } from '@/lib/config';
import { useColors } from '@/lib/useColors';
import { pageEdge } from '@/lib/theme';

/**
 * All of a home's photos, or its floor plans. A photo opens the full-screen
 * viewer. Not grouped by room: photos carry no room name yet (logged in
 * DESIGN.md, 2026-11-20).
 */
export default function Photos() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { code, plans } = useLocalSearchParams<{ code: string; plans?: string }>();
  const isPlans = plans === '1';
  const noun = isPlans ? 'floor plan' : 'photo';
  const listing = useListing(code ?? '');
  const photos = listing.data ? mediaUrls(listing.data, API_BASE_URL, isPlans) : [];

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: Math.max(32, insets.bottom + 16) }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader
          leading="back"
          title={isPlans ? 'Floor plans' : 'Photos'}
          subtitle={listing.data ? cardTitle(listing.data) : undefined}
        />
        {listing.isPending ? (
          <View style={styles.loading}>
            <LoadingSkeleton label={`Loading ${noun}s`} variant="full" count={2} />
          </View>
        ) : photos.length === 0 ? (
          <ScreenState
            kind={listing.isError ? 'error' : 'empty'}
            title={listing.isError ? `Couldn't load ${noun}s` : `No ${noun}s yet`}
            message={listing.isError ? 'Check your connection, then try again.' : `The owner hasn’t added ${noun}s for this home.`}
            action={listing.isError ? { label: 'Try again', onPress: () => void listing.refetch() } : undefined}
          />
        ) : (
          <View style={styles.photos}>
            <PhotoMosaic
              photos={photos}
              layout="gallery"
              noun={isPlans ? 'Floor plan' : 'Photo'}
              bleed={0}
              onOpen={(index) =>
                router.push({ pathname: '/photos/[code]', params: { code: code ?? '', index: String(index), ...(isPlans ? { plans: '1' } : {}) } })
              }
            />
          </View>
        )}
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  photos: { marginTop: 20 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 20 },
});
