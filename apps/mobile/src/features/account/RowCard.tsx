import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The outlined card Account's rows sit in. Each row is a `CardLine`. */
export function RowCard({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      <View style={styles.pull}>{children}</View>
    </View>
  );
}

/** The line over a row. The first one falls on the card's own edge, where it does not show. */
export function CardLine({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.line, { borderTopColor: c.line }]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  pull: { marginTop: -1 },
  line: { borderTopWidth: 1 },
});
