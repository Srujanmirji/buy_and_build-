import { StyleSheet, Text, View } from 'react-native';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { radius, textStyles, type Palette } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface BadgeProps {
  /** Always a word: the colour never says it alone. */
  label: string;
  /**
   * Left out: navy, for "New" and "Live". `neutral` is grey, `danger` a red
   * outline, a section's name its pale tint and `solid` the full blue.
   */
  tone?: SectionTone | 'danger' | 'solid';
}

function looks(c: Palette, tone: BadgeProps['tone']) {
  if (tone === undefined) return { fill: c.ink, ink: c.onInk, outline: c.ink };
  if (tone === 'danger') return { fill: c.page, ink: c.danger, outline: c.danger };
  if (tone === 'solid') return { fill: c.properties, ink: c.ink, outline: c.properties };
  const fill = tone === 'neutral' ? c.raised : toneColors(tone).pale;
  return { fill, ink: c.ink, outline: fill };
}

/** A small label with a word in it. Not tappable; it wraps instead of truncating. */
export function Badge({ label, tone }: BadgeProps) {
  const c = useColors();
  const { fill, ink, outline } = looks(c, tone);
  return (
    <View style={[styles.badge, { backgroundColor: fill, borderColor: outline }]}>
      <Text style={[textStyles.captionStrong, { color: ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: radius.badge,
    borderCurve: 'continuous',
  },
});
