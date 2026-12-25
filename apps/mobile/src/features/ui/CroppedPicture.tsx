import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

/** Where the drawing crops a picture: its CSS `object-position` as two fractions, then its zoom and the point that stays put. */
export interface Crop {
  x: number;
  y: number;
  zoom?: number;
  origin?: string;
}

/** A bundled picture covering its parent, which hides the overflow, cut where the drawing cuts it. Decorative. */
export function CroppedPicture({ source, crop }: { source: number; crop: Crop }) {
  const [box, setBox] = useState({ width: 0, height: 0 });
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
  picture: { position: 'absolute' },
});
