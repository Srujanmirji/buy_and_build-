import { StyleSheet, View } from 'react-native';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const ARCH = 68 * scale;

/** Still blocks where three listing cards will be: an arch at the left, lines at the right. */
export function ListingCardSkeleton({ label }: { label: string }) {
  const c = useColors();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.cards}>
      {[0, 1, 2].map((index) => (
        <View key={index} style={[styles.card, { backgroundColor: c.page }]}>
          <View style={[styles.photo, { backgroundColor: c.tint }]} />
          <View style={styles.words}>
            <View style={[styles.price, { backgroundColor: c.raised }]} />
            <View style={[styles.title, { backgroundColor: c.raised }]} />
            <View style={[styles.place, { backgroundColor: c.raised }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 10 },
  card: { flexDirection: 'row', gap: 14, padding: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: { width: ARCH * 2, height: 164 * scale, borderTopLeftRadius: ARCH, borderTopRightRadius: ARCH, borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  words: { flex: 1, paddingTop: 10, gap: 12 },
  price: { width: '55%', height: 22, borderRadius: radius.checkbox },
  title: { width: '85%', height: 14, borderRadius: radius.checkbox },
  place: { width: '65%', height: 14, borderRadius: radius.checkbox },
});
