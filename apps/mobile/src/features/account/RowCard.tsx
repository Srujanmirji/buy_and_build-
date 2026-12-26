import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The white card a group of `IconRow`s sits in. */
export function RowCard({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.page }]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.card, borderCurve: 'continuous' },
});
