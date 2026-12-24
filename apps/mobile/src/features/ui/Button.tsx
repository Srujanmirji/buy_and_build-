import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /**
   * Primary: the orange fill, one per screen. Secondary: raised grey.
   * Destructive: raised grey with a red label, for what cannot be undone.
   */
  variant?: 'primary' | 'secondary' | 'destructive';
  /** Before the words: a phone on "Call Imran S." */
  icon?: IconName;
  /**
   * Both 48 high and only as wide as their words. `small`: "Respond" in a card.
   * `pill`: tighter, in the label face, for "Call" in a row or "Block" in a sheet.
   */
  size?: 'regular' | 'small' | 'pill';
  isLoading?: boolean;
  disabled?: boolean;
  /** Said instead of the label where several buttons read the same: "Call Imran S." on a row's Call. */
  accessibilityLabel?: string;
  /** Read after the label, only when the result of the tap is not obvious. */
  accessibilityHint?: string;
  /** For a button that opens and closes something under it: read out as expanded or collapsed. */
  isExpanded?: boolean;
}

const HEIGHT = 56;

/**
 * The app's button: a solid pill, never glass. Busy keeps the fill and the
 * label and adds a spinner, so the button still says what it is doing;
 * disabled turns grey with muted words. That grey is `raised`, not the design's
 * proposed `surface`, which would vanish on a card or a sheet.
 *
 * Minimum height, not a fixed one, so the label can grow with the phone's
 * text size without clipping.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  size = 'regular',
  isLoading = false,
  disabled = false,
  accessibilityLabel = label,
  accessibilityHint,
  isExpanded,
}: ButtonProps) {
  const c = useColors();
  const isPrimary = variant === 'primary';
  const isInert = disabled || isLoading;
  // Callers often disable a button while it works; it should look busy then, not unavailable.
  const isOff = disabled && !isLoading;
  const fill = isPrimary && !isOff ? c.action : c.raised;
  const ink = isOff ? c.muted : isPrimary ? c.onAction : variant === 'destructive' ? c.danger : c.ink;

  return (
    <Pressable
      onPress={onPress}
      disabled={isInert}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isInert, busy: isLoading, expanded: isExpanded }}
      style={({ pressed }) => [styles.base, size !== 'regular' && styles.small, size === 'pill' && (icon ? styles.iconPill : styles.pill), { backgroundColor: fill }, pressed && styles.pressed]}
    >
      {isLoading ? <ActivityIndicator size="small" color={ink} /> : icon ? <Icon name={icon} size={20} color={ink} /> : null}
      <Text style={[size === 'pill' ? textStyles.labelStrong : textStyles.button, styles.label, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: HEIGHT,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { minHeight: minTouch, alignSelf: 'flex-start' },
  pill: { paddingHorizontal: 20 },
  iconPill: { paddingLeft: 14, paddingRight: 18 },
  label: { flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
