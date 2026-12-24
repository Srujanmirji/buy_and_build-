import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, shadows } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface OverlapCardProps {
  /** How far it reaches up over the header: give `ScreenHeader` the same `overlap`. */
  lift?: number;
  children: ReactNode;
}

/** A white floating card that overlaps the tinted header above it. The page's side margin is the parent's. */
export function OverlapCard({ lift = 28, children }: OverlapCardProps) {
  const c = useColors();
  return (
    <View style={[styles.card, { marginTop: -lift, backgroundColor: c.page }]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
});
