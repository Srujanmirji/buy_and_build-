import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';

export type StatusTone = 'neutral' | 'progress' | 'success' | 'warning' | 'error';

export interface StatusPillProps {
  /** Always a word ("Live", "Out for delivery"): the colour never says it alone. */
  label: string;
  tone: StatusTone;
}

/**
 * An order, listing or lead status. Not tappable, so no touch target; it
 * wraps instead of truncating, because a status cut short says nothing.
 * The word carries the status: only an error is coloured, as danger text.
 */
export function StatusPill({ label, tone }: StatusPillProps) {
  const c = useColors();
  return (
    <View style={[styles.pill, { backgroundColor: c.raised }]}>
      <Text style={[textStyles.caption, { color: tone === 'error' ? c.danger : c.ink }]}>{label}</Text>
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
