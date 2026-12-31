import { Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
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
  /** The least padding at the sides on every phone, so that a long row which scrolls shows part of what is left. */
  isTight?: boolean;
  /** On a `ScreenHeader`'s colour, where the outline is lost, so a tick shows it is on. */
  isOnHeader?: boolean;
  /** After the words: a cross on a filter that a tap takes off. */
  trailingIcon?: IconName;
}

/**
 * A filter or choice pill: white with an outline, on the section's tint with a dark outline when it is on.
 * An answer in a form is ticked too, as is a filter on a coloured header. The state is announced.
 */
export function Chip({
  label,
  isSelected,
  onPress,
  role = 'button',
  accessibilityLabel = label,
  isEqual,
  isTight = false,
  isOnHeader = false,
  trailingIcon,
}: ChipProps) {
  const c = useColors();
  const { width } = useWindowDimensions();
  // The design is 412 wide. On a narrower phone the sides give way evenly, so
  // a row of four stays the one line it was drawn as.
  const isTicked = isSelected && !isEqual && !trailingIcon && (role !== 'button' || isOnHeader);
  const side = isTight ? 12 : Math.max(12, Math.min(16, 16 - (412 - width) / 8));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={role === 'button' ? { selected: isSelected } : { checked: isSelected }}
      style={({ pressed }) => [
        styles.chip,
        {
          paddingHorizontal: side,
          backgroundColor: isSelected ? c.tint : c.page,
          borderColor: isSelected ? c.accent : c.controlLine,
        },
        isEqual && styles.equal,
        pressed && styles.pressed,
      ]}
    >
      {isTicked ? <Icon name="check" size={18} color={c.ink} /> : null}
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      {trailingIcon ? <Icon name={trailingIcon} size={16} color={c.ink} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  equal: { flex: 1, paddingHorizontal: 0 },
  pressed: { transform: [{ scale: 0.97 }] },
});
