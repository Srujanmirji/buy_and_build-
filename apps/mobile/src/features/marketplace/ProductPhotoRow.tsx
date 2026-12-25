import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { ASSET_BASE_URL } from '@/lib/config';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { productPhotos } from './productPhotos';

const open = (skuCode: string, index: number) =>
  router.push({
    pathname: '/material/[code]/photos',
    params: { code: skuCode, index: String(index) },
  });

/** Makes the product's picture open the viewer, where there is a photo to open. */
export function OpensPhotos({ product, children }: { product: Sku; children: ReactNode }) {
  if (productPhotos(product, ASSET_BASE_URL).length === 0) return children;
  return (
    <Pressable
      onPress={() => open(product.skuCode, 0)}
      accessibilityRole="imagebutton"
      accessibilityLabel={`Open photos of ${product.name}`}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {children}
    </Pressable>
  );
}

/** The product's photos in a row, when it has more than the one above. Each opens large. */
export function ProductPhotoRow({ product }: { product: Sku }) {
  const c = useColors();
  const photos = productPhotos(product, ASSET_BASE_URL);
  if (photos.length < 2) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.row}
      accessibilityLabel="All photos"
    >
      {photos.map((uri, index) => (
        <Pressable
          key={uri}
          onPress={() => open(product.skuCode, index)}
          accessibilityRole="button"
          accessibilityLabel={`Open photo ${index + 1} of ${photos.length}`}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <View style={[styles.thumb, { borderColor: c.line }]}>
            <Photo source={uri} isOnPlate />
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { marginTop: 16 },
  row: { gap: 10 },
  thumb: {
    width: 72,
    height: 72,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
