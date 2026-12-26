import { Animated, Pressable, StyleSheet } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { minTouch, radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface RoundIconButtonProps {
  icon: IconName;
  /** The only words this button has: "Back", "Share", "Delete Vidyanagar search". */
  label: string;
  onPress: () => void;
  /**
   * `onPhoto`: white square over a photo or a tinted header. `plain`: no fill,
   * for headers and sheets. `onPage`: grey square on the page. `viewer`: 56 dp,
   * for previous and next photo.
   */
  variant?: 'onPhoto' | 'plain' | 'onPage' | 'viewer';
  iconSize?: number;
  /** The icon in grey, for a quiet action such as Delete on a saved search. */
  isQuiet?: boolean;
  isDisabled?: boolean;
  /** For a button that stays on, such as Save. Leave out otherwise. */
  isSelected?: boolean;
  accessibilityHint?: string;
  /** Scales the icon alone, the square staying still: the save heart's pop. */
  iconScale?: Animated.Value;
}

/** A square button with rounded corners that is only an icon. On a card, make it the card's sibling, never its child. */
export function RoundIconButton({
  icon,
  label,
  onPress,
  variant = 'onPhoto',
  iconSize = 24,
  isQuiet = false,
  isDisabled = false,
  isSelected,
  accessibilityHint,
  iconScale,
}: RoundIconButtonProps) {
  const c = useColors();
  const fill = { onPhoto: c.overPhoto, plain: undefined, onPage: c.raised, viewer: c.raised }[
    variant
  ];
  const drawing = (
    <Icon name={icon} size={iconSize} color={isDisabled || isQuiet ? c.muted : c.ink} />
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, selected: isSelected }}
      style={({ pressed }) => [
        styles.button,
        variant === 'viewer' && styles.viewer,
        { backgroundColor: fill },
        pressed && styles.pressed,
      ]}
    >
      {iconScale ? (
        <Animated.View style={{ transform: [{ scale: iconScale }] }}>{drawing}</Animated.View>
      ) : (
        drawing
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewer: { width: 56, height: 56, borderRadius: radius.pill },
  pressed: { transform: [{ scale: 0.97 }] },
});
