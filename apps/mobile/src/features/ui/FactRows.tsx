import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface FactRowsProps {
  /** In reading order. Leave out what is not known rather than showing a dash. */
  facts: readonly { label: string; value: string }[];
}

/** Facts as name and answer (SPEC 4.21), in a bordered card of its own. Each pair is read out together. */
export function FactRows({ facts }: FactRowsProps) {
  const c = useColors();
  if (facts.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      {facts.map(({ label, value }, index) => (
        <View
          key={label}
          style={[styles.row, index > 0 && [styles.divided, { borderColor: c.line }]]}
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
  card: {
    paddingHorizontal: 16,
    paddingVertical: 2,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
  },
  divided: { borderTopWidth: 1 },
  label: { flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
});
