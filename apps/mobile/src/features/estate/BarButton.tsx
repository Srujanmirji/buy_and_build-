import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { minTouch, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface BarButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  trailingIcon?: IconName;
  /** `bar`: a third of the filter card. `line`: the small words beside the result count. */
  size: 'bar' | 'line';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  isDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The words that act on Search: Filters, Budget, the order and Save search. */
export function BarButton({ label, onPress, icon, trailingIcon, size, accessibilityLabel = label, accessibilityHint, isDisabled = false, style }: BarButtonProps) {
  const c = useColors();
  const isBar = size === 'bar';
  const color = isDisabled ? c.muted : c.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled }}
      style={({ pressed }) => [styles.button, isBar ? styles.bar : styles.line, style, pressed && styles.pressed]}
    >
      {icon ? <Icon name={icon} size={isBar ? 20 : 18} color={color} /> : null}
      <Text
        style={[isBar ? textStyles.labelSmall : textStyles.noteStrong, styles.label, { color }]}
        numberOfLines={isBar ? 1 : undefined}
        adjustsFontSizeToFit={isBar}
      >
        {label}
      </Text>
      {trailingIcon ? <Icon name={trailingIcon} size={16} color={color} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center' },
  bar: { flex: 1, minHeight: 52, paddingHorizontal: 4, justifyContent: 'center', gap: 6 },
  line: { minHeight: minTouch, gap: 4 },
  label: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
