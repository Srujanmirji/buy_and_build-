import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles, type Palette } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface BadgeProps {
  /** Always a word: the colour never says it alone. */
  label: string;
  /**
   * Left out: dark, for "New". `neutral` is grey, `tint` the section's own,
   * `good` green for done and live, `wait` amber for on hold, `danger` red.
   */
  tone?: 'neutral' | 'tint' | 'good' | 'wait' | 'danger' | 'solid';
}

function looks(c: Palette, tone: BadgeProps['tone']) {
  if (tone === undefined) return { fill: c.ink, ink: c.onInk };
  if (tone === 'danger') return { fill: c.dangerPale, ink: c.danger };
  if (tone === 'good') return { fill: c.goodPale, ink: c.good };
  if (tone === 'wait') return { fill: c.waitPale, ink: c.ink };
  if (tone === 'solid') return { fill: c.action, ink: c.onAction };
  return { fill: tone === 'neutral' ? c.raised : c.tint, ink: c.ink };
}

/** A small label with a word in it. Not tappable; it wraps instead of truncating. */
export function Badge({ label, tone }: BadgeProps) {
  const c = useColors();
  const { fill, ink } = looks(c, tone);
  return (
    <View style={[styles.badge, { backgroundColor: fill }]}>
      <Text style={[textStyles.captionStrong, { color: ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: 24,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
});
