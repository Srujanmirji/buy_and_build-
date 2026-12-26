import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface OverlapCardProps {
  /** Inside the card. 16, unless the board draws 14 or 18. */
  padding?: number;
  children: ReactNode;
}

/** The white card everything sits in, 12 under the header or the card before it. The page's side margin is the parent's. */
export function OverlapCard({ padding = 14, children }: OverlapCardProps) {
  const c = useColors();
  return <View style={[styles.card, { padding, backgroundColor: c.page }]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    marginTop: 12,
  },
});
