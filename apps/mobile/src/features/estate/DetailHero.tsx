import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { plotDrawing } from '@buybuild/utils/listing-highlights';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ASSET_BASE_URL } from '@/lib/config';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { statusLabel } from './detail/detailModel';
import { PlotTop } from './detail/PlotTop';
import { shareMessage } from './listingPage';
import { SaveHeart } from './SaveHeart';
import type { StickyActionChoice } from './stickyAction';

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Height over width of the opening photo, as each page is drawn on a 412 wide frame. */
function photoRatio(listing: PublicListing, contact: StickyActionChoice['kind']): number {
  // Only the poster has no action on their own home.
  if (contact === 'none') return 348 / 412;
  if (!listing.isAvailable) return 400 / 412;
  if (contact === 'sign_in') return 320 / 412;
  // Shorter once the number is shown, refused, or there are none left.
  if (contact !== 'reveal') return 348 / 412;
  if (listing.propertyType === 'pg') return 372 / 412;
  if (listing.propertyType === 'commercial_office' || listing.propertyType === 'commercial_shop') return 440 / 412;
  return (listing.purpose === 'rent' ? 420 : 452) / 412;
}

/**
 * The top of a property's page: its photo under the status bar (a plot's plan,
 * when its size is known), with back, share and save over it and the house tab
 * saying what it is. A home off the market is grey.
 */
export function DetailHero({
  listing,
  photos,
  contact,
}: {
  listing: PublicListing;
  photos: readonly string[];
  /** Where the viewer stands with the number: each state is drawn with its own height of photo. */
  contact: StickyActionChoice['kind'];
}) {
  const share = () => void Share.share({ message: shareMessage(listing, ASSET_BASE_URL) });
  const openPhotos = () => router.push(`/properties/${listing.listingCode}/photos`);
  const drawing = plotDrawing(listing);
  const top = (
    <>
      <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
      <View style={styles.gap} />
      <RoundIconButton icon="share" label="Share" onPress={share} />
      <SaveHeart listing={listing} />
    </>
  );

  return (
    <Greyed isGrey={!listing.isAvailable}>
      {drawing ? (
        <PlotTop drawing={drawing} photo={photos[0] ?? null} status={statusLabel(listing)} top={top} onPhotos={openPhotos} />
      ) : (
        <PhotoTop
          photo={photos[0] ?? null}
          ratio={photoRatio(listing, contact)}
          status={statusLabel(listing)}
          noPhotoLabel="No photos yet"
          photoLabel={`Open photo gallery, ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`}
          onPressPhoto={photos.length > 0 ? openPhotos : undefined}
          // A home off the market is drawn without the button; its photo still opens them.
          corner={listing.isAvailable && photos.length > 0 ? <AllPhotos onPress={openPhotos} /> : null}
          top={top}
        />
      )}
    </Greyed>
  );
}

export function AllPhotos({ onPress }: { onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.all, { backgroundColor: c.overPhoto }, pressed && styles.pressed]}
    >
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>All photos</Text>
    </Pressable>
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
  all: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
  pressed: { transform: [{ scale: 0.97 }] },
  grey: { filter: [{ grayscale: 1 }] },
  wash: { position: 'absolute', left: 0, right: 0, bottom: 0, mixBlendMode: 'saturation', pointerEvents: 'none' },
});
