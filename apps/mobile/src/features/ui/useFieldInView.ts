import { useEffect, useEffectEvent, useRef } from 'react';
import { Keyboard, ScrollView, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type View } from 'react-native';
import { scrollToShow } from '@/lib/keyboardSheet';

/**
 * A ScrollView that can bring something into sight: as far as it takes, and
 * never past that thing's top. Spread `scrollProps` onto the ScrollView.
 * On iPhone it also does so for the field being typed in: the keyboard makes a
 * sheet or page shorter, which can leave that field below what shows. Android
 * scrolls it back by itself.
 */
export function useScrollIntoView(isTyping: boolean) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const showView = (target: Pick<View, 'measureInWindow'>, isAnimated = true) =>
    scroll.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) =>
      target.measureInWindow((_targetX, targetTop, _targetWidth, targetHeight) => {
        const by = scrollToShow({ top: targetTop, height: targetHeight }, { top, height });
        if (by !== 0) scroll.current?.scrollTo({ y: Math.max(0, offset.current + by), animated: isAnimated });
      }),
    );
  const showField = () => {
    const field = TextInput.State.currentlyFocusedInput();
    if (process.env.EXPO_OS !== 'ios' || !isTyping || !field) return;
    showView(field);
  };
  // iOS scrolls to the field too, flush with the edge, which cuts its focus ring: once it has finished, ask again.
  const showSettled = useEffectEvent(showField);
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => showSettled());
    return () => subscription.remove();
  }, []);
  const scrollProps = {
    ref: scroll,
    onLayout: showField,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  };
  return { scrollProps, showView };
}

/** Only the field kept in sight. Spread it onto the ScrollView. */
export const useFieldInView = (isTyping: boolean) => useScrollIntoView(isTyping).scrollProps;
