import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { HouseShape } from '@/features/ui/HouseShape';
import { useColors } from '@/lib/useColors';

export interface StepProgressProps {
  /** The step on screen, from 1. It counts as filled. */
  step: number;
  total: number;
}

const GAP = 4;
const HEIGHT = 32.5;

/** A row of houses over a form in steps. Goes in `ScreenHeader`'s `below`; "3 of 7" goes in its `right`. */
export function StepProgress({ step, total }: StepProgressProps) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const each = (width - GAP * (total - 1)) / total;
  return (
    <View
      style={styles.row}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Progress"
      accessibilityValue={{ min: 0, max: total, now: step, text: `Step ${step} of ${total}` }}
    >
      {width > 0
        ? Array.from({ length: total }, (_, index) => (
            <HouseShape
              key={index}
              width={each}
              height={HEIGHT}
              roof={11}
              radius={0}
              fill={index < step ? c.ink : c.page}
              stroke={c.ink}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'stretch', flexDirection: 'row', gap: GAP, minHeight: HEIGHT },
});
