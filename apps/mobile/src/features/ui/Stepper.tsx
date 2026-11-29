import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface StepperProps {
  value: number;
  onChange: (next: number) => void;
  /** The seller's minimum order: the quantity cannot go below it. */
  min: number;
  max?: number;
  /** The seller's step, so 50 bags goes 50, 100, 150. */
  step?: number;
  /** What is being counted, read with the number: "Quantity, 50 bags". */
  label: string;
  unit?: string;
}

/**
 * A quantity stepper (screen 15). One adjustable element for screen readers,
 * so VoiceOver's swipe up/down and TalkBack's volume keys change it, plus two
 * 44 pt / 48 dp buttons for touch.
 */
export function Stepper({ value, onChange, min, max = Number.MAX_SAFE_INTEGER, step = 1, label, unit }: StepperProps) {
  const c = useColors();
  const canDecrease = value - step >= min;
  const canIncrease = value + step <= max;
  const spoken = unit ? `${value} ${unit}` : String(value);

  const decrease = () => canDecrease && onChange(value - step);
  const increase = () => canIncrease && onChange(value + step);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: spoken }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => (event.nativeEvent.actionName === 'increment' ? increase() : decrease())}
      style={[styles.box, { borderColor: c.control, backgroundColor: c.surface }]}
    >
      <StepButton symbol="−" isEnabled={canDecrease} onPress={decrease} />
      <Text style={[textStyles.headline, styles.value, { color: c.ink }]}>{spoken}</Text>
      <StepButton symbol="+" isEnabled={canIncrease} onPress={increase} />
    </View>
  );
}

function StepButton({ symbol, isEnabled, onPress }: { symbol: string; isEnabled: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!isEnabled}
      // The parent is the accessible element; these are for fingers only.
      importantForAccessibility="no"
      accessibilityElementsHidden
      style={({ pressed }) => [styles.button, pressed && { backgroundColor: c.surfaceDim }]}
    >
      <Text style={[textStyles.title, { color: isEnabled ? c.ink : c.control }]}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  button: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
