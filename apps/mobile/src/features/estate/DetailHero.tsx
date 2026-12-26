import { router } from 'expo-router';
import { Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ASSET_BASE_URL } from '@/lib/config';
import { useColors } from '@/lib/useColors';
import { MediaPills, type MediaPill } from './detail/parts';
import { unavailableLabel } from './listingDisplay';
import { shareMessage, youtubeLink } from './listingPage';
import { SaveHeart } from './SaveHeart';

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export const shareListing = (listing: PublicListing) =>
  void Share.share({ message: shareMessage(listing, ASSET_BASE_URL) });

/**
 * The top of a property's page: its photo under the status bar, with back,
 * share and save over it, and how many photos and plans there are at its foot.
 * A home off the market is grey and says so.
 */
export function DetailHero({
  listing,
  photos,
  planCount,
  isOwn,
}: {
  listing: PublicListing;
  photos: readonly string[];
  planCount: number;
  /** Nobody saves their own home. */
  isOwn: boolean;
}) {
  const code = listing.listingCode;
  const openPhotos = () => router.push(`/properties/${code}/photos`);
  const openPlans = () => router.push({ pathname: '/properties/[code]/photos', params: { code, plans: '1' } });
  const pills: MediaPill[] = [
    ...(listing.isAvailable ? [] : [{ label: unavailableLabel(listing) }]),
    ...(photos.length > 0 ? [{ label: `Photos ${photos.length}`, accessibilityLabel: `All photos, ${photos.length}`, onPress: openPhotos }] : []),
    ...(planCount > 0
      ? [{ label: `Floor ${planCount === 1 ? 'plan' : 'plans'} ${planCount}`, accessibilityLabel: `All floor plans, ${planCount}`, onPress: openPlans }]
      : []),
    ...(listing.video || youtubeLink(listing) ? [{ label: 'Video', accessibilityLabel: 'Video, with the photos', onPress: openPhotos }] : []),
  ];

  return (
    <Greyed isGrey={!listing.isAvailable}>
      <PhotoTop
        photo={photos[0] ?? null}
        noPhotoLabel="No photos yet"
        photoLabel={`Open photo gallery, ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`}
        onPressPhoto={photos.length > 0 ? openPhotos : undefined}
        corner={pills.length > 0 ? <MediaPills pills={pills} /> : null}
        isCornerLeft
        top={
          <>
            <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
            <View style={styles.gap} />
            <RoundIconButton icon="share" label="Share" onPress={() => shareListing(listing)} />
            {isOwn ? null : <SaveHeart listing={listing} />}
          </>
        }
      />
    </Greyed>
  );
}

/** Android has a grayscale filter; iPhone has none, so there a white layer takes the colour out by blending. */
function Greyed({ isGrey, children }: { isGrey: boolean; children: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  if (!isGrey) return children;
  const isIos = process.env.EXPO_OS === 'ios';
  return (
    <View style={!isIos && styles.grey}>
      {children}
      {isIos ? <View style={[styles.wash, { top: -insets.top, backgroundColor: c.page }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { flex: 1 },
  grey: { filter: [{ grayscale: 1 }] },
  wash: { position: 'absolute', left: 0, right: 0, bottom: 0, mixBlendMode: 'saturation', pointerEvents: 'none' },
});
