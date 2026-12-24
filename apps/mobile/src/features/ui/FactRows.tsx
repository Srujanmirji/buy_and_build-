import { StyleSheet, Text, View } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface FactRowsProps {
  /** In reading order. Leave out what is not known rather than showing a dash. */
  facts: readonly { label: string; value: string }[];
}

/** Facts as name and answer (SPEC 4.21): "Facing … East". Each pair is read out together. */
export function FactRows({ facts }: FactRowsProps) {
  const c = useColors();
  return (
    <View style={styles.list}>
      {facts.map(({ label, value }) => (
        <View key={label} style={styles.row} accessible accessibilityLabel={`${label}, ${value}`}>
          <Text style={[textStyles.body, styles.label, { color: c.muted }]}>{label}</Text>
          <Text style={[textStyles.body, styles.value, { color: c.ink }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  label: { flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
});
