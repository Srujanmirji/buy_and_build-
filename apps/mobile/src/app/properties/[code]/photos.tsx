import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { mediaUrls } from '@/features/estate/listingPage';
import { useListing } from '@/features/estate/useListings';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { API_BASE_URL } from '@/lib/config';
import { useColors } from '@/lib/useColors';
import { radius } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';

const PAGE_EDGE = 16;
const LARGE_HEIGHT = 220;
const PAIR_HEIGHT = 140;
/** One large photo, then a pair, then repeat (screen 6). */
const PATTERN = 3;

/**
 * All photos (screen 6), over the property's own page. A
 * photo opens the full-screen viewer. Not grouped by room: photos carry no
 * room name yet (logged in DESIGN.md, 2026-11-20).
 */
export default function Photos() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code, plans } = useLocalSearchParams<{ code: string; plans?: string }>();
  const isPlans = plans === '1';
  const noun = isPlans ? 'floor plan' : 'photo';
  const listing = useListing(code ?? '');
  const photos = listing.data ? mediaUrls(listing.data, API_BASE_URL, isPlans) : [];

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={[styles.page, { paddingBottom: PAGE_EDGE + bottomInset }]}>
      <Stack.Screen options={{ title: isPlans ? 'Floor plans' : 'Photos' }} />
      {listing.isPending ? (
        <LoadingSkeleton label={`Loading ${noun}s`} variant="full" count={2} />
      ) : photos.length === 0 ? (
        <ScreenState kind={listing.isError ? 'error' : 'empty'} title={listing.isError ? `Couldn't load ${noun}s` : `No ${noun}s yet`} message={listing.isError ? 'Check your connection, then try again.' : `The owner hasn’t added ${noun}s for this home.`} action={listing.isError ? { label: 'Try again', onPress: () => void listing.refetch() } : undefined} />
      ) : (
        <View style={styles.grid}>
          {photos.map((uri, index) => {
            const isLarge = index % PATTERN === 0;
            return (
              <Pressable
                key={uri}
                onPress={() => router.push({ pathname: '/photos/[code]', params: { code: code ?? '', index: String(index), ...(isPlans ? { plans: '1' } : {}) } })}
                accessibilityRole="button"
                accessibilityLabel={`${isPlans ? 'Floor plan' : 'Photo'} ${index + 1} of ${photos.length}. Opens full screen`}
                style={[styles.cell, isLarge ? styles.large : styles.half, { backgroundColor: c.surfaceDim }]}
              >
                <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: PAGE_EDGE, flexGrow: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { borderRadius: radius.control, overflow: 'hidden' },
  large: { width: '100%', height: LARGE_HEIGHT },
  half: { flexGrow: 1, flexBasis: '45%', height: PAIR_HEIGHT },
});
