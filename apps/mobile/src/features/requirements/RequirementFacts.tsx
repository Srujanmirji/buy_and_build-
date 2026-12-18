import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { requirementRows, type RequirementFacts as Facts } from './requirementDisplay';

/** What a requirement asks for, one "Label: value" line each, read in order by a screen reader. */
export function RequirementFacts({ facts }: { facts: Facts }) {
  const c = useColors();
  const rows = requirementRows(facts);
  return (
    <View style={styles.list}>
      {rows.map((row) => (
        <Text key={row.label} style={[textStyles.subheadline, { color: c.ink }]} accessibilityLabel={`${row.label}: ${row.value}`}>
          <Text style={{ color: c.muted }}>{row.label}: </Text>
          {row.value}
        </Text>
      ))}
      {facts.note ? <Text style={[textStyles.subheadline, { color: c.ink }]}>“{facts.note}”</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: 4 } });
