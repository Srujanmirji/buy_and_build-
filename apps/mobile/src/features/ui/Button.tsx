import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles, type Palette } from '@/lib/theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  /**
   * Primary: the section's fill, one per screen. Soft: its tint, for the button
   * on a card in a list. Secondary: white with a dark outline. Destructive: solid red, for what cannot be undone. Dark:
   * a near-black fill, on a tinted card. Dashed: an outline in dashes, for a file not added yet. Quiet: a grey fill.
   */
  variant?: 'primary' | 'soft' | 'secondary' | 'destructive' | 'dark' | 'dashed' | 'quiet';
  /** Before the words: a phone on "Call Imran S." */
  icon?: IconName;
  /**
   * `small` and `pill` are 48 high and only as wide as their words: "Respond"
   * in a card. `pill` is tighter: "Call" in a row or "Block" in a sheet.
   */
  size?: 'regular' | 'small' | 'pill';
  /**
   * A `small` or `pill` button takes its parent's width: a 48 high full-width
   * button, or "Call" in a column of a set width.
   */
  isStretched?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  /** Said instead of the label where several buttons read the same: "Call Imran S." on a row's Call. */
  accessibilityLabel?: string;
  /** Read after the label, only when the result of the tap is not obvious. */
  accessibilityHint?: string;
  /** For a button that opens and closes something under it: read out as expanded or collapsed. */
  isExpanded?: boolean;
}

const HEIGHT = 52;
/** Ink at this strength on the grey fill is still 4.5:1 or better. */
const OFF_OPACITY = 0.7;

function looks(c: Palette, variant: NonNullable<ButtonProps['variant']>) {
  return {
    primary: { fill: c.action, ink: c.onAction, outline: c.action },
    soft: { fill: c.tint, ink: c.ink, outline: c.tint },
    secondary: { fill: c.page, ink: c.ink, outline: c.ink },
    destructive: { fill: c.danger, ink: c.page, outline: c.danger },
    dark: { fill: c.ink, ink: c.onInk, outline: c.ink },
    dashed: { fill: c.page, ink: c.ink, outline: c.controlLine },
    quiet: { fill: c.raised, ink: c.ink, outline: c.raised },
  }[variant];
}

/**
 * The app's button. Busy keeps the fill and the label and adds a spinner, so
 * the button still says what it is doing; disabled turns grey with fainter words.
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
  isStretched = false,
  isLoading = false,
  disabled = false,
  accessibilityLabel = label,
  accessibilityHint,
  isExpanded,
}: ButtonProps) {
  const c = useColors();
  const isInert = disabled || isLoading;
  // Callers often disable a button while it works; it should look busy then, not unavailable.
  const isOff = disabled && !isLoading;
  const { fill, ink, outline } = looks(c, isOff ? 'quiet' : variant);

  return (
    <Pressable
      onPress={onPress}
      disabled={isInert}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isInert, busy: isLoading, expanded: isExpanded }}
      style={({ pressed }) => [
        styles.base,
        size !== 'regular' && styles.small,
        size === 'pill' && styles.pill,
        isStretched && styles.stretched,
        { backgroundColor: fill, borderColor: outline },
        variant === 'dashed' && !isOff && styles.dashed,
        pressed && styles.pressed,
      ]}
    >
      {/* Always its own native view: Android crashes moving the icon out of it when the fade goes on or off. */}
      <View collapsable={false} style={[styles.content, isOff && styles.off]}>
        {isLoading ? (
          <ActivityIndicator size="small" color={ink} />
        ) : icon ? (
          <Icon name={icon} size={20} color={ink} />
        ) : null}
        <Text
          style={[
            size === 'regular' ? textStyles.button : textStyles.buttonSmall,
            styles.label,
            { color: ink },
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: HEIGHT,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: {
    minHeight: minTouch,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  pill: { paddingHorizontal: 14 },
  dashed: { borderWidth: 2, borderStyle: 'dashed' },
  stretched: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  off: { opacity: OFF_OPACITY },
  label: { flexShrink: 1, textAlign: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
