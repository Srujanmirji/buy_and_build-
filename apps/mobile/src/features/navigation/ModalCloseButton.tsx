import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch } from '@/lib/theme';

/**
 * Close, top left of a full-screen modal (checkout, sign-in, post wizard).
 * A full-screen modal has no swipe to dismiss, so without this it traps you.
 *
 * Sign-in can be the only screen left after a redirect, so Close falls back
 * to Home rather than doing nothing: browsing never needs an account.
 */
export function ModalCloseButton() {
  const c = useColors();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Pressable
      onPress={close}
      accessibilityRole="button"
      accessibilityLabel="Close"
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name="close" size={24} color={c.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Android starts the title right where this ends; iPhone centres it.
  button: {
    minHeight: minTouch,
    minWidth: minTouch,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: process.env.EXPO_OS === 'android' ? 16 : 0,
  },
  pressed: { opacity: 0.75 },
});
