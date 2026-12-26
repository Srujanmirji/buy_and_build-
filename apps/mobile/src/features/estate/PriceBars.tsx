import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface PriceBar {
  label: string;
  amount: string;
  paise: number;
}

/** Prices side by side, each bar as long as its share of the highest. */
export function PriceBars({ bars }: { bars: readonly PriceBar[] }) {
  const c = useColors();
  const highest = Math.max(...bars.map((bar) => bar.paise));
  return (
    <View style={styles.bars}>
      {bars.map(({ label, amount, paise }) => (
        <View key={label} style={styles.bar} accessible accessibilityLabel={`${label}, ${amount}`}>
          <View style={styles.line}>
            <Text style={[textStyles.label, { color: c.ink }]}>{label}</Text>
            <Text style={[textStyles.label, { color: c.ink }]}>{amount}</Text>
          </View>
          <View style={[styles.track, { backgroundColor: c.tint }]}>
            <View
              style={[
                styles.track,
                { backgroundColor: c.action, width: `${(100 * paise) / highest}%` },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { gap: 12 },
  bar: { gap: 4 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  track: { height: 10, borderRadius: radius.pill },
});
