import { StyleSheet, Text, View } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface StatTrioProps {
  /** Three spread across the row (Property), or two side by side (Business). */
  stats: readonly { value: string; label: string }[];
}

/** Large numbers with a word under each (SPEC 4.20). Larger text wraps them on to more rows. */
export function StatTrio({ stats }: StatTrioProps) {
  const c = useColors();
  return (
    <View style={[styles.row, stats.length > 2 ? styles.spread : styles.pair]}>
      {stats.map(({ value, label }) => (
        <View key={label} style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
          <Text style={[textStyles.title, { color: c.ink }]}>{value}</Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  spread: { justifyContent: 'space-between', columnGap: 16 },
  pair: { columnGap: 72 },
  stat: { gap: 2 },
});
