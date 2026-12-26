import { StyleSheet, Text, View } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface FactRowsProps {
  /** In reading order. Leave out what is not known rather than showing a dash. */
  facts: readonly { label: string; value: string }[];
}

/** Facts as name and answer (SPEC 4.21), as plain lines inside a white card. Each pair is read out together. */
export function FactRows({ facts }: FactRowsProps) {
  const c = useColors();
  if (facts.length === 0) return null;
  return (
    <View>
      {facts.map(({ label, value }) => (
        <View
          key={label}
          style={styles.row}
          accessible
          accessibilityLabel={`${label}, ${value}`}
        >
          <Text style={[textStyles.bodySmall, styles.label, { color: c.muted }]}>{label}</Text>
          <Text style={[textStyles.label, styles.value, { color: c.ink }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 5,
  },
  // Without it a long answer squeezes the name into four lines.
  label: { flexShrink: 1, minWidth: '34%' },
  value: { flexShrink: 1, textAlign: 'right' },
});
