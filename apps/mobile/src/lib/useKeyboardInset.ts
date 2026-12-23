import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keyboardOverlap } from './keyboard';

/**
 * The space to leave at the bottom of a view that reaches the bottom of the
 * window, so the Android keyboard does not cover it; 0 while it is closed. On a
 * form's ScrollView, Android then scrolls the focused field into what is left.
 *
 * Edge to edge, the window no longer shrinks for the keyboard
 * (docs.expo.dev/guides/keyboard-handling). Measured up from the bottom of the
 * window, so it needs no header height and is the same in a `Modal`. Always 0
 * on iPhone, which reports the keyboard its own way.
 *
 * `below` is for a view above the tab bar: the height under it, which the
 * keyboard covers without covering the view.
 */
export function useKeyboardInset(below = 0): number {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(() => Keyboard.metrics()?.height ?? 0);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', (event) => setHeight(event.endCoordinates.height)),
      Keyboard.addListener('keyboardDidHide', () => setHeight(0)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return process.env.EXPO_OS === 'android' ? keyboardOverlap(height, bottom, below) : 0;
}
