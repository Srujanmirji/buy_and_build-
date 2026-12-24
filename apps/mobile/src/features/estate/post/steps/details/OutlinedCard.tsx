import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** An outlined card round a few questions that belong together. */
export function OutlinedCard({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { borderColor: c.line, backgroundColor: c.page }]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 20, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
});
