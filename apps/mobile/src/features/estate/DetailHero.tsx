import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Share, StyleSheet, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { PhotoHero, type PhotoHeroProps } from '@/features/ui/PhotoHero';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ASSET_BASE_URL } from '@/lib/config';
import { shareMessage } from './listingPage';
import { SaveHeart } from './SaveHeart';

interface DetailHeroProps
  extends Pick<PhotoHeroProps, 'title' | 'titleLabel' | 'isTitleSelectable' | 'titleUnit' | 'line' | 'detail'> {
  listing: PublicListing;
  photos: readonly string[];
  children: ReactNode;
}

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The top of a property's page: its photo under the status bar, with back,
 * share and save over it. Tapping the photo opens the gallery. The words are
 * the price, or the owner's number once it is revealed.
 */
export function DetailHero({ listing, photos, children, ...words }: DetailHeroProps) {
  const share = () => void Share.share({ message: shareMessage(listing, ASSET_BASE_URL) });

  return (
    <PhotoHero
      {...words}
      photo={photos[0] ?? null}
      ratio={640 / 412}
      textRise={120}
      actionsGap={24}
      fallbackIcon="home"
      noPhotoLabel="No photos yet"
      photoLabel={`Open photo gallery, ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`}
      onPressPhoto={photos.length > 0 ? () => router.push(`/properties/${listing.listingCode}/photos`) : undefined}
      top={
        <View style={styles.bar}>
          <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
          <View style={styles.right}>
            <RoundIconButton icon="share" label="Share" onPress={share} />
            <SaveHeart listing={listing} />
          </View>
        </View>
      }
    >
      {children}
    </PhotoHero>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between' },
  right: { flexDirection: 'row', gap: 8 },
});
