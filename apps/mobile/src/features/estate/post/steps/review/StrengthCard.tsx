import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How complete the listing is, as a bar, with what would make it stronger under it. */
export function StrengthCard({ percent, children }: { percent: number; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { borderColor: c.line }]}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>Listing strength {percent}%</Text>
      <View
        style={[styles.track, { backgroundColor: c.propertiesPale }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Listing strength"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: c.ink }]} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  track: { height: 12, marginTop: 12, marginBottom: 10, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 12, borderRadius: radius.pill },
});
