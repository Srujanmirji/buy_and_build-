import { Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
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
  /** Shares its row equally with its neighbours, with no padding at the sides. */
  isEqual?: boolean;
}

/**
 * A filter or choice chip: white with an outline, filled navy when it is on.
 * The state is announced too, so it never rests on colour alone.
 */
export function Chip({ label, isSelected, onPress, role = 'button', accessibilityLabel = label, isEqual }: ChipProps) {
  const c = useColors();
  const { width } = useWindowDimensions();
  // The design is 412 wide. On a narrower phone the sides give way evenly, so
  // a row of four stays the one line it was drawn as.
  const side = Math.max(12, Math.min(16, 16 - (412 - width) / 8));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={role === 'button' ? { selected: isSelected } : { checked: isSelected }}
      style={({ pressed }) => [
        styles.chip,
        { paddingHorizontal: side, backgroundColor: isSelected ? c.ink : c.page, borderColor: isSelected ? c.ink : c.controlLine },
        isEqual && styles.equal,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.labelSmall, { color: isSelected ? c.onInk : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  equal: { flex: 1, paddingHorizontal: 0 },
  pressed: { transform: [{ scale: 0.97 }] },
});
