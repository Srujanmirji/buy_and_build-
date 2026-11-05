import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { ListingPhoto } from '@buybuild/contracts/types';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { colors, fonts, radius } from '@/lib/theme';

const PAGE_PADDING = 20;
const PHOTO_HEIGHT = 240;

/**
 * Every photo the poster uploaded, cover first, one per swipe with a counter.
 * Photos are served by the API, so they resolve against its origin. No photos
 * draws nothing: a grey box reads as a broken image.
 */
export function PhotoStrip({ title, photos }: { title: string; photos: readonly ListingPhoto[] }) {
  const { width } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const photoWidth = width - PAGE_PADDING * 2;
  const uris = photos.flatMap((photo) => {
    const uri = imageUri(photo.url, API_BASE_URL);
    return uri ? [{ id: photo.id, uri }] : [];
  });

  if (uris.length === 0) return null;

  return (
    <View style={styles.strip}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => setAt(Math.round(event.nativeEvent.contentOffset.x / photoWidth))}
      >
        {uris.map((photo, index) => (
          <Image
            key={photo.id}
            source={{ uri: photo.uri }}
            style={[styles.photo, { width: photoWidth }]}
            resizeMode="cover"
            accessible
            accessibilityLabel={`${title}, photo ${index + 1} of ${uris.length}`}
          />
        ))}
      </ScrollView>
      {uris.length > 1 ? (
        <Text style={styles.count} accessibilityElementsHidden importantForAccessibility="no">
          {at + 1} / {uris.length}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { borderRadius: radius.card, overflow: 'hidden', marginBottom: 10 },
  photo: { height: PHOTO_HEIGHT, backgroundColor: colors.surfaceDim },
  count: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    color: colors.white,
    fontSize: 12,
    fontFamily: fonts.bold,
    backgroundColor: colors.scrim,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
});
