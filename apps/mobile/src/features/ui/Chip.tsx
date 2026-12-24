import { useContext } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { InsideSheet } from '@/features/ui/insideSheet';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface ChipProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
  /** `radio` or `checkbox` when it answers a question in a form. */
  role?: 'button' | 'radio' | 'checkbox';
  /** More than the visible words, such as the question it answers: "Bedrooms: 3 BHK". */
  accessibilityLabel?: string;
}

/**
 * A filter or choice chip: a grey pill that turns white when it is on. The
 * weight of the words changes too, and the state is announced, so it never
 * rests on colour alone.
 */
export function Chip({ label, isSelected, onPress, role = 'button', accessibilityLabel = label }: ChipProps) {
  const c = useColors();
  const isInSheet = useContext(InsideSheet);
  const { width } = useWindowDimensions();
  // The design is 412 wide. On a narrower phone the sides give way evenly, so
  // a row of four stays the one line it was drawn as.
  const side = isInSheet ? 12 : Math.max(12, Math.min(20, 20 - (412 - width) / 8));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={role === 'button' ? { selected: isSelected } : { checked: isSelected }}
      style={({ pressed }) => [
        styles.chip,
        { paddingHorizontal: side, backgroundColor: isSelected ? c.ink : isInSheet ? c.raised : c.surface },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[isSelected ? textStyles.labelStrong : textStyles.label, { color: isSelected ? c.onInk : c.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  pressed: { opacity: 0.75 },
});
