import { StyleSheet, View } from 'react-native';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ListingCardSkeletonProps {
  label: string;
  /** Page 2 draws one card height, so this no longer changes anything. */
  photoHeight?: number;
  /** The first result's own height, as drawn. */
  height?: number;
}

/** Still grey blocks where two listing cards will be, each with its white words plate. */
export function ListingCardSkeleton({ label, height = 336 }: ListingCardSkeletonProps) {
  const c = useColors();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.cards}>
      {[0, 1].map((index) => (
        <View key={index} style={[styles.card, { height: height * scale, backgroundColor: c.raised }]}>
          <View style={[styles.plate, { backgroundColor: c.page }]}>
            <View style={[styles.price, { backgroundColor: c.raised }]} />
            <View style={[styles.title, { backgroundColor: c.raised }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 12 },
  card: { justifyContent: 'flex-end', padding: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  plate: { padding: 16, gap: 12, borderRadius: radius.control, borderCurve: 'continuous' },
  price: { width: 120, height: 22, borderRadius: radius.checkbox },
  title: { width: 180, height: 14, borderRadius: radius.checkbox },
});
