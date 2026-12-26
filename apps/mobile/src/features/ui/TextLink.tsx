import { Pressable, StyleSheet, Text } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { minTouch, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface TextLinkProps {
  label: string;
  onPress: () => void;
  /**
   * `section`: "See all" beside a title, underlined. `quiet`: underlined, "Edit profile".
   * `low`: underlined and greyer, "Report or block". `strong`: underlined in ink.
   * `danger`: underlined, "Delete account". `toolbar`: no underline, "Filters", "Buy".
   */
  variant?: 'section' | 'quiet' | 'low' | 'strong' | 'danger' | 'toolbar';
  /** Before the words: "Filters". */
  icon?: IconName;
  /** After the words: a chevron on "Newest first". */
  trailingIcon?: IconName;
  /** More than the visible words where several links read the same: "Edit price". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** `link` when it opens a web page. */
  role?: 'button' | 'link';
  isDisabled?: boolean;
  /** At the right edge: a word narrower than 48 still ends on the margin. `section` always does. */
  isAtEnd?: boolean;
  /** On a `ScreenHeader`'s bar, in its own colour. */
  isOnHeader?: boolean;
}

/** Words that act (SPEC 4.5), 48 dp high whatever their size on screen. */
export function TextLink({
  label,
  onPress,
  variant = 'quiet',
  icon,
  trailingIcon,
  accessibilityLabel = label,
  accessibilityHint,
  role = 'button',
  isDisabled = false,
  isAtEnd = variant === 'section',
  isOnHeader = false,
}: TextLinkProps) {
  const c = useColors();
  const color = isOnHeader
    ? c.onHeader
    : isDisabled
      ? c.muted
      : {
          section: c.ink,
          quiet: c.ink,
          low: c.muted,
          strong: c.ink,
          danger: c.danger,
          toolbar: c.ink,
        }[variant];
  const isUnderlined = variant !== 'toolbar';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled }}
      // "See all" and its arrow are drawn close together.
      style={({ pressed }) => [
        styles.link,
        variant === 'section' && styles.tight,
        isAtEnd && styles.end,
        pressed && styles.pressed,
      ]}
    >
      {icon ? <Icon name={icon} size={22} color={color} /> : null}
      <Text
        style={[textStyles.buttonSmall, styles.label, { color }, isUnderlined && styles.underlined]}
      >
        {label}
      </Text>
      {trailingIcon ? <Icon name={trailingIcon} size={18} color={color} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    minHeight: minTouch,
    minWidth: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tight: { gap: 2 },
  end: { justifyContent: 'flex-end' },
  label: { flexShrink: 1 },
  underlined: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.75 },
});
