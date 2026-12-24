import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface StepProgressProps {
  /** The step on screen, from 1. It counts as filled. */
  step: number;
  total: number;
}

/** The bar over a form in steps (SPEC 4.23). Goes in `ScreenHeader`'s `below`; "3 of 7" goes in its `right`. */
export function StepProgress({ step, total }: StepProgressProps) {
  const c = useColors();
  return (
    <View
      style={styles.bar}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Progress"
      accessibilityValue={{ min: 0, max: total, now: step, text: `Step ${step} of ${total}` }}
    >
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[styles.part, { backgroundColor: index < step ? c.ink : c.raised }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 4 },
  part: { flex: 1, height: 4, borderRadius: radius.pill },
});
