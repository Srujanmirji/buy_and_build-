import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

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
 * The ⋯ button and its menu (My listings, My businesses). Android: a 48 dp
 * button opening a bottom sheet that lists every action, with Close, back or
 * a tap above it to cancel. Not the system dialog: it keeps only three
 * buttons, so a fourth action and Cancel were silently dropped.
 * iPhone uses `ActionMenu.ios.tsx`, the SwiftUI menu that opens from the button.
 */
export function ActionMenu({ title, accessibilityLabel, items, isDisabled = false }: ActionMenuProps) {
  const c = useColors();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <>
      <Pressable
        onPress={() => setIsOpen(true)}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled: isDisabled, busy: isDisabled }}
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: c.surfaceDim }]}
      >
        <Icon name="more" size={22} color={c.ink} />
      </Pressable>
      <Sheet isVisible={isOpen} title={title} onClose={close}>
        <View>
          {items.map((item) => (
            <Pressable
              key={item.label}
              onPress={() => {
                close();
                item.onPress();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: c.surfaceDim }]}
            >
              <Text style={[textStyles.body, { color: item.isDestructive ? c.error : c.ink }]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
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
  item: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: 8, borderRadius: radius.control },
});
