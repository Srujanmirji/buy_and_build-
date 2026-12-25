import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, shadows } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface OverlapCardProps {
  /** How far it reaches up over the header: give `ScreenHeader` the same `overlap`. */
  lift?: number;
  /** Inside the card. 16, unless the board draws 14 or 18. */
  padding?: number;
  children: ReactNode;
}

/** A white floating card that overlaps the tinted header above it. The page's side margin is the parent's. */
export function OverlapCard({ lift = 28, padding = 16, children }: OverlapCardProps) {
  const c = useColors();
  return (
    <View style={[styles.card, { marginTop: -lift, padding, backgroundColor: c.page }]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
});
