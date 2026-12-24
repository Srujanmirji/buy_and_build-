import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Still grey blocks where two listing cards will be, as the design's Loading screen draws them. */
export function ListingCardSkeleton({ label, photoHeight = 300 }: { label: string; photoHeight?: number }) {
  const c = useColors();
  const block = { backgroundColor: c.surface };
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={[styles.photo, block, { aspectRatio: 372 / photoHeight }]} />
      <View style={[styles.price, block]} />
      <View style={[styles.title, block]} />
      <View style={[styles.line, block]} />
      <View style={[styles.next, block]} />
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { borderRadius: radius.card },
  price: { width: 104, height: 24, marginTop: 21, borderRadius: radius.pill },
  title: { width: 204, height: 18, marginTop: 13, borderRadius: radius.pill },
  line: { width: 208, height: 14, marginTop: 11, borderRadius: radius.pill },
  next: { height: 264, marginTop: 45, borderRadius: radius.card },
});
