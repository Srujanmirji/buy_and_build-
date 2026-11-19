import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import type { Palette } from '@/lib/theme';
import { radius, textStyles } from '@/lib/theme';

export type StatusTone = 'neutral' | 'progress' | 'success' | 'warning' | 'error';

export interface StatusPillProps {
  /** Always a word ("Live", "Out for delivery"): the colour only repeats it. */
  label: string;
  tone: StatusTone;
}

const TONES: Record<StatusTone, (c: Palette) => { background: string; ink: string }> = {
  neutral: (c) => ({ background: c.surfaceDim, ink: c.muted }),
  progress: (c) => ({ background: c.actionPale, ink: c.actionText }),
  success: (c) => ({ background: c.successPale, ink: c.success }),
  warning: (c) => ({ background: c.warningPale, ink: c.warning }),
  error: (c) => ({ background: c.errorPale, ink: c.error }),
};

/**
 * An order, listing or lead status. Not tappable, so no touch target; it
 * wraps instead of truncating, because a status cut short says nothing.
 */
export function StatusPill({ label, tone }: StatusPillProps) {
  const look = TONES[tone](useColors());
  return (
    <View style={[styles.pill, { backgroundColor: look.background }]}>
      <Text style={[textStyles.caption, { color: look.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
});
