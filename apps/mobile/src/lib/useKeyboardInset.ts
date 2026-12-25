import { useEffect, useState } from 'react';
import { Dimensions, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { iosKeyboardOverlap, keyboardOverlap } from './keyboard';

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

/**
 * What the keyboard covers of the bottom of the window, on both phones: for a
 * view that nothing else moves, such as a sheet. It moves with the iPhone's keyboard.
 *
 * `isAnimated` is false in a sheet: a layout animation started while the sheet
 * still slides in loses the change, and leaves the sheet behind the keyboard.
 */
export function useKeyboardCover(isAnimated = true): number {
  const android = useKeyboardInset();
  const [ios, setIos] = useState(0);

  useEffect(() => {
    if (process.env.EXPO_OS !== 'ios') return;
    const subscription = Keyboard.addListener('keyboardWillChangeFrame', (event) => {
      if (isAnimated) Keyboard.scheduleLayoutAnimation(event);
      setIos(iosKeyboardOverlap(Dimensions.get('window').height, event.endCoordinates.screenY));
    });
    return () => subscription.remove();
  }, [isAnimated]);

  return process.env.EXPO_OS === 'ios' ? ios : android;
}
