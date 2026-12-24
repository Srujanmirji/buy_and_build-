import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HOME_CARD_HEIGHT, HOME_CARD_WIDTH } from './HomeCard';

/** The four chip blocks' widths, as drawn. */
const CHIP_SHARES = [1, 1, 0.8, 1.6];

/** Home while its homes load: still blocks where the real things will be. The section header is the screen's. */
export function HomeLoading() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const left = pageEdge + insets.left;
  const sides = { paddingLeft: left, paddingRight: pageEdge + insets.right };
  const block = (style: ViewStyle, color: string = c.raised) => (
    <View style={[styles.block, { backgroundColor: color }, style]} />
  );

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading homes">
      <View style={[styles.hero, sides, { backgroundColor: c.properties }]}>
        <Text style={[textStyles.pageTitle, { color: c.ink }]}>Loading homes</Text>
        <View style={styles.chips}>
          {CHIP_SHARES.map((share, index) => (
            <View key={index} style={[styles.chip, { flex: share, backgroundColor: c.propertiesPale }]} />
          ))}
        </View>
        <View style={[styles.search, { backgroundColor: c.page }]} />
        <View style={[styles.picture, { backgroundColor: c.propertiesStep1 }]} />
      </View>
      <View style={[styles.lifted, sides]}>
        <OverlapCard lift={0}>
          <View style={styles.priceRow}>
            <View style={styles.priceWords}>
              {block({ width: 104 * scale, height: 28 })}
              {block({ width: 150 * scale, height: 14, marginTop: 10 })}
            </View>
            {block({ width: 126 * scale, height: 48, borderRadius: radius.control })}
          </View>
        </OverlapCard>
      </View>
      <View style={[styles.cards, { paddingLeft: left }]}>
        {block({ width: 168, height: 24 })}
        <View style={styles.row}>
          {[0, 1].map((index) => (
            <View key={index} style={[styles.card, { backgroundColor: c.raised }]}>
              <View style={[styles.plate, { backgroundColor: c.page }]}>
                {block({ width: 120, height: 22 })}
                {block({ width: 180 * scale, height: 14, marginTop: 12 })}
                {block({ width: 96, height: 14, marginTop: 8 })}
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { maxWidth: '100%', borderRadius: radius.checkbox, borderCurve: 'continuous' },
  priceWords: { flexShrink: 1 },
  hero: { paddingTop: 22 },
  chips: { marginTop: 18, flexDirection: 'row', gap: 8 },
  chip: { height: 48, borderRadius: radius.control, borderCurve: 'continuous' },
  search: { marginTop: 12, height: 56, borderRadius: radius.tile, borderCurve: 'continuous' },
  picture: { marginTop: 58, marginBottom: 26, marginHorizontal: 16, height: 190 * scale, borderRadius: radius.card },
  lifted: { marginTop: -46 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cards: { paddingTop: 48 },
  row: { marginTop: 20, flexDirection: 'row', gap: 12, overflow: 'hidden' },
  card: {
    width: HOME_CARD_WIDTH,
    height: HOME_CARD_HEIGHT,
    justifyContent: 'flex-end',
    padding: 10,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  plate: { padding: 16, borderRadius: radius.control, borderCurve: 'continuous' },
});
