import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageTitle } from '@/features/estate/detail/detailModel';
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { mediaPhotos } from '@/features/estate/listingPage';
import { PlanImage } from '@/features/estate/PlanImage';
import { useListing } from '@/features/estate/useListings';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PhotoMosaic } from '@/features/ui/PhotoMosaic';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { API_BASE_URL } from '@/lib/config';
import { pageEdge, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far the photos and plans stand up into the header's tint, as drawn. */
const LIFT = 170;

/**
 * All of a home's photos, or its floor plans (boards Gallery and FloorPlans). A
 * photo or a plan opens the full-screen viewer.
 */
export default function Photos() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { code, plans } = useLocalSearchParams<{ code: string; plans?: string }>();
  const isPlans = plans === '1';
  const noun = isPlans ? 'floor plan' : 'photo';
  const listing = useListing(code ?? '');
  const photos = listing.data ? mediaPhotos(listing.data, API_BASE_URL, isPlans) : [];
  // A house panel stands below the header; only cards reach up into it.
  const lift = listing.isPending || photos.length > 0 ? LIFT : 0;
  const open = (index: number) =>
    router.push({ pathname: '/photos/[code]', params: { code: code ?? '', index: String(index), ...(isPlans ? { plans: '1' } : {}) } });

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: Math.max(32, insets.bottom + 16) }]}
      >
        <ScreenHeader
          leading="back"
          tone="properties"
          overlap={lift}
          title={isPlans ? 'Floor plans' : 'Photos'}
          subtitle={listing.data ? pageTitle(listing.data) : undefined}
        />
        <View style={{ marginTop: -lift, paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
          {listing.isPending ? (
            <LoadingSkeleton label={`Loading ${noun}s`} variant="full" count={2} />
          ) : photos.length === 0 ? null : isPlans ? (
            <Plans plans={photos} onOpen={open} />
          ) : (
            <Gallery photos={photos} onOpen={open} />
          )}
        </View>
        {!listing.isPending && photos.length === 0 ? (
          <ScreenState
            kind={listing.isError ? 'error' : 'empty'}
            title={listing.isError ? `Couldn't load ${noun}s` : `No ${noun}s yet`}
            message={listing.isError ? 'Check your connection, then try again.' : `The owner hasn’t added ${noun}s for this home.`}
            action={listing.isError ? { label: 'Try again', onPress: () => void listing.refetch() } : undefined}
          />
        ) : null}
      </ScrollView>
      <StatusBarCover tone="properties" />
    </View>
  );
}

function Gallery({ photos, onOpen }: { photos: readonly LabelledPhoto[]; onOpen: (index: number) => void }) {
  const c = useColors();
  return (
    <View>
      {/* Only the first photo floats: its shadow, on a box its shape behind it. */}
      <View style={[styles.firstShadow, { backgroundColor: c.surface }]} />
      <PhotoMosaic
        photos={photos.map((photo) => photo.uri)}
        labels={photos.map((photo) => photo.label)}
        layout="gallery"
        onOpen={onOpen}
      />
    </View>
  );
}

function Plans({ plans, onOpen }: { plans: readonly LabelledPhoto[]; onOpen: (index: number) => void }) {
  const c = useColors();
  return (
    <View style={styles.plans}>
      {plans.map(({ uri }, index) => (
        <Pressable
          key={uri}
          onPress={() => onOpen(index)}
          accessibilityRole="button"
          accessibilityLabel={`Floor plan ${index + 1} of ${plans.length}. Opens full screen`}
          style={({ pressed }) => [
            styles.plan,
            { backgroundColor: c.page },
            index === 0 ? styles.floating : [styles.outlined, { borderColor: c.line }],
            pressed && styles.pressed,
          ]}
        >
          <PlanImage uri={uri} style={styles.drawing} isLarge />
          <View style={styles.caption}>
            <Text style={[textStyles.rowTitle, styles.words, { color: c.ink }]}>
              Plan {index + 1} of {plans.length}
            </Text>
            <Icon name="chevronRight" size={20} color={c.ink} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  // 372 by 340 is the large photo as drawn (`galleryLayout`).
  firstShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    aspectRatio: 372 / 340,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  plans: { gap: 12 },
  plan: { padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  floating: { boxShadow: shadows.card },
  outlined: { borderWidth: 1 },
  drawing: { width: '100%', aspectRatio: 340 / 288 },
  caption: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
  pressed: { opacity: 0.75 },
});
