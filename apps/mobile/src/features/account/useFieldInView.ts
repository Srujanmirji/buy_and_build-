import { useRef } from 'react';
import {
  ScrollView,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { scrollToShow } from '@/lib/keyboardSheet';

/**
 * iPhone: the keyboard makes the page shorter, which can leave the field being
 * typed in below what shows. Android scrolls it back by itself. `show` runs on
 * layout (the keyboard arrived) and on focus (it was already up).
 * ponytail: the same as the private hook in features/ui/Sheet.tsx; use that once it is exported.
 */
export function useFieldInView(isTyping: boolean) {
  const ref = useRef<ScrollView>(null);
  const offset = useRef(0);
  const show = () => {
    const field = TextInput.State.currentlyFocusedInput();
    if (process.env.EXPO_OS !== 'ios' || !isTyping || !field) return;
    ref.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) =>
      field.measureInWindow((_fieldX, fieldTop, _fieldWidth, fieldHeight) => {
        const by = scrollToShow({ top: fieldTop, height: fieldHeight }, { top, height });
        if (by !== 0)
          ref.current?.scrollTo({ y: Math.max(0, offset.current + by), animated: true });
      }),
    );
  };
  const track = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  };
  return { ref, show, track };
}
