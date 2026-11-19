import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface ChipProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

const isAndroid = process.env.EXPO_OS === 'android';

/** Android draws a 32 dp chip and lets the touch area reach 48 dp around it. */
const ANDROID_CHIP_HEIGHT = 32;
const ANDROID_SLOP = (minTouch - ANDROID_CHIP_HEIGHT) / 2;

/**
 * A filter or choice chip (DESIGN.md, Navigation table).
 *
 * iPhone: a 44 pt pill, orange fill when selected. Android: a Material filter
 * chip, 32 dp with a 48 dp touch area, tinted with a tick when selected. The
 * selected state is also announced, so it never rests on colour alone.
 */
export function Chip({ label, isSelected, onPress }: ChipProps) {
  const c = useColors();

  const look = isAndroid
    ? {
        backgroundColor: isSelected ? c.indicator : c.surface,
        borderColor: isSelected ? c.indicator : c.control,
        ink: c.ink,
      }
    : {
        backgroundColor: isSelected ? c.action : c.surface,
        borderColor: isSelected ? c.action : c.border,
        ink: isSelected ? c.onAction : c.ink,
      };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      hitSlop={isAndroid ? ANDROID_SLOP : undefined}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: look.backgroundColor, borderColor: look.borderColor },
        pressed && styles.pressed,
      ]}
    >
      {isAndroid && isSelected ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="check" size={18} color={look.ink} />
        </View>
      ) : null}
      <Text style={[textStyles.subheadline, { color: look.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: isAndroid ? ANDROID_CHIP_HEIGHT : minTouch,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.chip,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  pressed: { opacity: 0.75 },
});
