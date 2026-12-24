import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { isPictureName, PICTURE_ICONS, PICTURES } from '@/features/ui/pictures';
import { useColors } from '@/lib/useColors';

/** Where the drawing crops a picture: its CSS `object-position` as two fractions, then its zoom and the point that stays put. */
export interface Crop {
  x: number;
  y: number;
  zoom?: number;
  origin?: string;
}

const CENTRE: Crop = { x: 0.5, y: 0.5 };

/** For the pictures that are not already cut to the drawn frame. */
export const CROPS: Readonly<Record<string, Crop>> = {
  walling: { x: 0.8, y: 0.7, zoom: 1.2, origin: '80% 100%' },
  aggregates: { x: 0, y: 1, zoom: 1.5, origin: '0% 80%' },
  concrete: { x: 0.62, y: 0.5 },
  tiles: { x: 0.6, y: 1, zoom: 1.35, origin: '75% 90%' },
  electrical: { x: 0.72, y: 0.5 },
  paints: { x: 0.56, y: 0 },
  plywood: { x: 0.5, y: 0.9, zoom: 1.25, origin: '55% 80%' },
  cctv_networking: { x: 0.62, y: 0 },
  fans_appliances: { x: 0.58, y: 0 },
  adhesives: { x: 0.55, y: 1 },
  safety: { x: 0.34, y: 0.5 },
  // No picture for these two yet; the drawn crops are ready for when there is.
  doors_windows: { x: 1, y: 0.12 },
  modular_kitchen: { x: 0.5, y: 0 },
};

/** A category's picture filling its parent, or its icon when we have none we may ship. Decorative: the name is beside it. */
export function CategoryPicture({ slug, crop = CROPS[slug] ?? CENTRE }: { slug: string; crop?: Crop }) {
  const c = useColors();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const name = isPictureName(slug) ? slug : null;
  const source = name ? PICTURES[name] : null;
  const icon: IconName = name ? PICTURE_ICONS[name] : 'box';

  if (source === null) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.empty, { backgroundColor: c.materialsPale }]}>
        <Icon name={icon} size={40} color={c.ink} />
      </View>
    );
  }

  const file = Image.resolveAssetSource(source);
  const ratio = file.width / file.height;
  const width = Math.max(box.width, box.height * ratio);
  const height = width / ratio;
  return (
    <View
      style={[StyleSheet.absoluteFill, { transform: [{ scale: crop.zoom ?? 1 }], transformOrigin: crop.origin }]}
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {box.width > 0 ? (
        <Image
          source={source}
          style={[styles.picture, { width, height, left: (box.width - width) * crop.x, top: (box.height - height) * crop.y }]}
          accessibilityIgnoresInvertColors
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center' },
  picture: { position: 'absolute' },
});
