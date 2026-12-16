import { router } from 'expo-router';
import { Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon, type IconName } from '@/features/ui/Icon';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { photoUrls } from './listingDisplay';
import { SaveHeart } from './SaveHeart';

const HERO_HEIGHT = 340;
const EDGE = 16;

/**
 * The details photo (screen 5), full-bleed under the status bar, with back,
 * share and save over it and the photo count. Tapping it opens the gallery.
 *
 * The buttons sit on a light disc so they read on any photo. DESIGN-AUDIT.md
 * asks for system glass buttons here; those come with Expo UI (IOS.md 3.0).
 */
export function DetailHero({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const photos = photoUrls(listing, API_BASE_URL);
  const [cover] = photos;

  // The website's page for this home; without a site address set, the words alone.
  const share = () =>
    void Share.share({
      message: ASSET_BASE_URL
        ? `${listing.title} — ${ASSET_BASE_URL.replace(/\/+$/, '')}/properties/${listing.listingCode}`
        : `${listing.title} (${listing.listingCode}) on Buy N Build`,
    });

  return (
    // Only iOS insets the scroll view below the status bar, so only there is there anything to pull up.
    <View style={[styles.hero, { marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0, minHeight: HERO_HEIGHT + insets.top }]}>
      <Pressable
        onPress={() => photos.length > 0 && router.push(`/properties/${listing.listingCode}/photos`)}
        disabled={photos.length === 0}
        accessibilityRole="button"
        accessibilityLabel={photos.length > 0 ? `Open photo gallery, ${photos.length} photos` : 'No photos yet'}
        style={StyleSheet.absoluteFill}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
            <Icon name="home" size={32} color={c.muted} />
            <Text style={[textStyles.footnote, { color: c.muted }]}>No photos yet</Text>
          </View>
        )}
      </Pressable>

      <View style={[styles.bar, { top: insets.top + 8, left: EDGE + insets.left, right: EDGE + insets.right }]}>
        <Disc icon="chevronLeft" label="Back" onPress={() => router.back()} />
        <View style={styles.right}>
          <Disc icon="share" label="Share" onPress={share} />
          <SaveHeart listing={listing} />
        </View>
      </View>

      {photos.length > 1 ? (
        <View style={[styles.count, { right: EDGE + insets.right, backgroundColor: c.scrim }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="camera" size={14} color={c.white} />
          <Text style={[textStyles.caption, { color: c.white }]}>1 / {photos.length}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Disc({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.disc, { backgroundColor: c.pageWash }]}
    >
      <Icon name={icon} size={20} color={c.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { overflow: 'hidden' },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  bar: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  right: { flexDirection: 'row', gap: 10 },
  disc: { width: minTouch, height: minTouch, borderRadius: minTouch / 2, alignItems: 'center', justifyContent: 'center' },
  count: {
    position: 'absolute',
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
});
