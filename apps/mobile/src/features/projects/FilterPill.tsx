import { Pressable, StyleSheet, Text } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A filter on the header's colour: tinted once it narrows the list. It opens its choices, or is itself on or off. */
export function FilterPill({
  icon,
  label,
  said,
  isOn,
  isSwitch = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  /** The question with its answer, for a screen reader. */
  said: string;
  isOn: boolean;
  isSwitch?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityState={isSwitch ? { checked: isOn } : undefined}
      accessibilityLabel={said}
      accessibilityHint={isSwitch ? undefined : 'Opens the choices'}
      style={({ pressed }) => [styles.pill, { backgroundColor: isOn ? c.tint : c.page, borderColor: isOn ? c.accent : c.page }, pressed && styles.pressed]}
    >
      <Icon name={isSwitch && isOn ? 'check' : icon} size={18} color={c.ink} />
      <Text style={[textStyles.labelSmall, styles.words, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12.5, borderWidth: 1.5, borderRadius: radius.pill },
  words: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
