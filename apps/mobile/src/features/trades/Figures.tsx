import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface Figure {
  value: number;
  label: string;
}

/** Numbers side by side, each with its words under it, inside a white card. */
export function Figures({ figures }: { figures: readonly Figure[] }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.row}>
      {figures.map(({ value, label }) => (
        // Grows with the text, so one moves to the next row before its words are broken.
        <View
          key={label}
          style={[styles.figure, { flexBasis: 88 * fontScale }]}
          accessible
          accessibilityLabel={`${value} ${label}`}
        >
          <Text style={[textStyles.price, { color: c.ink }]}>{value}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  figure: { flexGrow: 1 },
});
