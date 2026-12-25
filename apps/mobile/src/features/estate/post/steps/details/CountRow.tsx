import { StyleSheet, Text, View } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError } from '../../fields';
import { RowItem } from '../../parts';
import { CountButton, CountValue, type CountProps } from './CountTile';

/** A line of a `RowCard`: "Passenger lifts", minus, 2, plus. */
export function CountRow(count: CountProps) {
  const c = useColors();
  return (
    <RowItem>
      <View style={styles.row}>
        <Text style={[textStyles.body, styles.label, { color: c.ink }]}>{count.label}</Text>
        <CountButton {...count} by={-1} fill={c.propertiesPale} />
        <CountValue {...count} style={[textStyles.heading, styles.value, { color: c.ink }]} />
        <CountButton {...count} by={1} fill={c.propertiesPale} />
      </View>
      <FieldError message={count.error} />
    </RowItem>
  );
}

const styles = StyleSheet.create({
  // The drawing's 10 at the right, against the card's own 16.
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -6 },
  label: { flex: 1 },
  value: { width: 44, textAlign: 'center' },
});
