import { Alert, Pressable, StyleSheet } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius } from '@/lib/theme';

export interface ActionMenuItem {
  label: string;
  /** Drawn red; put it last. */
  isDestructive?: boolean;
  onPress: () => void;
}

export interface ActionMenuProps {
  /** Heads the menu: what it acts on ("2 BHK in Vidyanagar"). */
  title: string;
  /** The ⋯ button's spoken name: "Actions for 2 BHK in Vidyanagar". */
  accessibilityLabel: string;
  items: readonly ActionMenuItem[];
  isDisabled?: boolean;
}

/**
 * The ⋯ button and its menu (My listings). Android: a 48 dp button opening a
 * system dialog with the actions and Cancel. iPhone uses `ActionMenu.ios.tsx`,
 * the SwiftUI menu that opens from the button.
 */
export function ActionMenu({ title, accessibilityLabel, items, isDisabled = false }: ActionMenuProps) {
  const c = useColors();

  const open = () =>
    Alert.alert(title, undefined, [
      ...items.map((item) => ({
        text: item.label,
        style: item.isDestructive ? ('destructive' as const) : ('default' as const),
        onPress: item.onPress,
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  return (
    <Pressable
      onPress={open}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled, busy: isDisabled }}
      style={({ pressed }) => [styles.button, pressed && { backgroundColor: c.surfaceDim }]}
    >
      <Icon name="more" size={22} color={c.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: minTouch,
    minHeight: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
});
