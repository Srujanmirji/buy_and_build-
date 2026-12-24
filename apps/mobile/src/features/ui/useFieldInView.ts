import { useRef } from 'react';
import { ScrollView, TextInput, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { scrollToShow } from '@/lib/keyboardSheet';

/**
 * iPhone: the keyboard makes a sheet or page shorter, which can leave the field
 * that opened it below what shows. Android scrolls it back by itself.
 * Spread it onto the ScrollView.
 */
export function useFieldInView(isTyping: boolean) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const show = () => {
    const field = TextInput.State.currentlyFocusedInput();
    if (process.env.EXPO_OS !== 'ios' || !isTyping || !field) return;
    scroll.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) =>
      field.measureInWindow((_fieldX, fieldTop, _fieldWidth, fieldHeight) => {
        const by = scrollToShow({ top: fieldTop, height: fieldHeight }, { top, height });
        if (by !== 0) scroll.current?.scrollTo({ y: Math.max(0, offset.current + by), animated: true });
      }),
    );
  };
  return {
    ref: scroll,
    onLayout: show,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  };
}
