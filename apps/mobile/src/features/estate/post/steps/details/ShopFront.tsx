import { StyleSheet, Text, View } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const STRIPES = Array.from({ length: 14 }, (_, index) => index);

/** "14 feet wide, 12 feet high", or the one that is known. */
const sizeLine = (width: string, height: string): string =>
  [width && `${width} feet wide`, height && `${height} feet high`].filter(Boolean).join(', ');

/** A shop front seen from the street, with its width and height said under it. */
export function ShopFront({ width, height }: { width: string; height: string }) {
  const c = useColors();
  const size = sizeLine(width, height);
  return (
    // The fields under the drawing say the same sizes.
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.awning}>
        {STRIPES.map((index) => (
          <View key={index} style={[styles.stripe, { backgroundColor: index % 2 === 0 ? c.accent : c.tintStrong }]} />
        ))}
      </View>
      <View style={[styles.front, { backgroundColor: c.raised }]}>
        <View style={[styles.window, { backgroundColor: c.page }]} />
        <View style={[styles.door, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.captionStrong, { color: c.ink }]}>Door</Text>
        </View>
        <View style={[styles.window, { backgroundColor: c.page }]} />
      </View>
      {size ? <Text style={[textStyles.label, styles.size, { color: c.ink }]}>{size}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  awning: { flexDirection: 'row', height: 22, borderTopLeftRadius: 8, borderTopRightRadius: 8, overflow: 'hidden' },
  stripe: { flex: 1 },
  front: { flexDirection: 'row', gap: 10, height: 120, padding: 12 },
  window: { flex: 2, borderRadius: 4 },
  door: { flex: 1.1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  size: { marginTop: 10, textAlign: 'center' },
});
