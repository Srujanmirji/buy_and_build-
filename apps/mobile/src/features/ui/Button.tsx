import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /**
   * Primary: the orange fill, one per screen. Secondary: outlined. Destructive:
   * outlined with a red label, for what cannot be undone (iOS and Material both
   * mark it by colour of the text, not a red fill).
   */
  variant?: 'primary' | 'secondary' | 'destructive';
  isLoading?: boolean;
  disabled?: boolean;
  /** Read after the label, only when the result of the tap is not obvious. */
  accessibilityHint?: string;
  /** For a button that opens and closes something under it: read out as expanded or collapsed. */
  isExpanded?: boolean;
}

/**
 * The app's button. A solid fill, never glass: the HIG keeps Liquid Glass for
 * the control layer, and Contact owner, Pay and Add to cart are content.
 *
 * Minimum height, not a fixed one, so the label can grow with the phone's
 * text size without clipping.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  isLoading = false,
  disabled = false,
  accessibilityHint,
  isExpanded,
}: ButtonProps) {
  const c = useColors();
  const isPrimary = variant === 'primary';
  const isInert = disabled || isLoading;
  const ink = isPrimary ? c.onAction : variant === 'destructive' ? c.error : c.ink;

  return (
    <Pressable
      onPress={onPress}
      disabled={isInert}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isInert, busy: isLoading, expanded: isExpanded }}
      style={({ pressed }) => [
        styles.base,
        isPrimary
          ? { backgroundColor: pressed ? c.actionPressed : c.action }
          : { borderWidth: 1, borderColor: c.control, backgroundColor: pressed ? c.surfaceDim : c.surface },
        disabled && styles.disabled,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={ink} />
      ) : (
        <Text style={[textStyles.headline, styles.label, { color: ink }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouch,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radius.button,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
  disabled: { opacity: 0.45 },
});
