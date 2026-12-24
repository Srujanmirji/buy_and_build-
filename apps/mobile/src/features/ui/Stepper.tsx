import { useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { InsideSheet } from '@/features/ui/insideSheet';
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
  /** Drawn and read out in place of the number: "9+", or a dash when nothing is chosen yet. */
  valueText?: { shown: string; spoken: string };
}

/**
 * A quantity stepper (screen 15). One adjustable element for screen readers,
 * so VoiceOver's swipe up/down and TalkBack's volume keys change it, plus two
 * 48 dp buttons for touch.
 */
export function Stepper({ value, onChange, min, max = Number.MAX_SAFE_INTEGER, step = 1, label, unit, valueText }: StepperProps) {
  const c = useColors();
  // A sheet is `surface` itself, so there the control is one step lighter, as a chip is.
  const isInSheet = useContext(InsideSheet);
  const canDecrease = value - step >= min;
  const canIncrease = value + step <= max;
  const plain = unit ? `${value} ${unit}` : String(value);

  const decrease = () => canDecrease && onChange(value - step);
  const increase = () => canIncrease && onChange(value + step);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: valueText?.spoken ?? plain }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => (event.nativeEvent.actionName === 'increment' ? increase() : decrease())}
      style={[styles.box, { backgroundColor: isInSheet ? c.raised : c.surface }]}
    >
      <StepButton icon="minus" isEnabled={canDecrease} onPress={decrease} />
      <Text style={[textStyles.body, styles.value, { color: c.ink }]}>{valueText?.shown ?? plain}</Text>
      <StepButton icon="plus" isEnabled={canIncrease} onPress={increase} />
    </View>
  );
}

function StepButton({ icon, isEnabled, onPress }: { icon: 'minus' | 'plus'; isEnabled: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!isEnabled}
      // The parent is the accessible element; these are for fingers only.
      importantForAccessibility="no"
      accessibilityElementsHidden
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name={icon} size={24} color={isEnabled ? c.ink : c.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: radius.pill,
  },
  button: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  value: { minWidth: 24, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
