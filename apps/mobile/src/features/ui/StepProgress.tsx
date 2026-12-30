import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface StepProgressProps {
  /** The step on screen, from 1. It counts as filled. */
  step: number;
  total: number;
  /** What this step is about: "Photos". */
  name?: string;
}

/** Where a form in steps has got to: "Step 3 of 7", and a bar per step. Goes in `ScreenHeader`'s `below`, or at the top of a page that scrolls (`WizardHeader`). */
export function StepProgress({ step, total, name }: StepProgressProps) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={name ? `Progress, ${name}` : 'Progress'}
      accessibilityValue={{ min: 0, max: total, now: step, text: `Step ${step} of ${total}` }}
    >
      <View style={styles.words}>
        <Text
          style={[textStyles.captionStrong, { color: c.ink }]}
        >{`Step ${step} of ${total}`}</Text>
        {name ? <Text style={[textStyles.caption, { color: c.muted }]}>{name}</Text> : null}
      </View>
      <View style={styles.bars}>
        {Array.from({ length: total }, (_, index) => (
          <View
            key={index}
            style={[styles.bar, { backgroundColor: index < step ? c.accent : c.raised }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  bars: { flexDirection: 'row', gap: 4, marginTop: 8 },
  bar: { flex: 1, height: 6, borderRadius: radius.pill },
});
