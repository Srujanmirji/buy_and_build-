import { StyleSheet, Text, View } from 'react-native';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A measured side on a drawing: a line with an end mark at each side of its length. Only a real length is written. */
export function Dimension({ label, isUpright = false }: { label: string; isUpright?: boolean }) {
  const c = useColors();
  const ink = { backgroundColor: c.ink };
  const tick = <View style={[isUpright ? styles.tickAcross : styles.tickDown, ink]} />;
  const line = <View style={[isUpright ? styles.lineDown : styles.lineAcross, ink]} />;
  return (
    // The field under the drawing says the same length.
    <View style={isUpright ? styles.upright : styles.across} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tick}
      {line}
      {label ? <Text style={[textStyles.heading, styles.label, { color: c.ink }]}>{label}</Text> : null}
      {line}
      {tick}
    </View>
  );
}

const styles = StyleSheet.create({
  across: { flexDirection: 'row', alignItems: 'center' },
  upright: { flex: 1, alignItems: 'center' },
  tickDown: { width: 2, height: 12 },
  tickAcross: { width: 12, height: 2 },
  lineAcross: { flex: 1, height: 2 },
  lineDown: { flex: 1, width: 2 },
  label: { paddingHorizontal: 6, paddingVertical: 2, textAlign: 'center' },
});
