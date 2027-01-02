import { useEffect, useEffectEvent, useRef } from 'react';
import { Keyboard, ScrollView, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scrollTarget, scrollToShow } from '@/lib/keyboardSheet';

/**
 * A ScrollView that can bring something into sight: as far as it takes, and
 * never past that thing's top. Spread `scrollProps` onto the ScrollView.
 * On iPhone it also does so for the field being typed in: the keyboard makes a
 * sheet or page shorter, which can leave that field below what shows. Android
 * scrolls it back by itself.
 */
export function useScrollIntoView(isTyping: boolean) {
  const scroll = useRef<ScrollView>(null);
  // Unknown until it first scrolls: at rest a page under the status bar is not at 0.
  const offset = useRef<number>(null);
  const insets = useSafeAreaInsets();
  /** The field being typed in, and its height when last looked at. */
  const typed = useRef<{ field: unknown; height: number }>(null);
  const showView = (
    target: Pick<View, 'measureInWindow'>,
    isAnimated = true,
    hasGrown = false,
  ) =>
    scroll.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) =>
      target.measureInWindow((_targetX, targetTop, _targetWidth, targetHeight) => {
        const field = TextInput.State.currentlyFocusedInput();
        if (target === field) typed.current = { field, height: targetHeight };
        const by = scrollToShow({ top: targetTop, height: targetHeight }, { top, height }, hasGrown);
        if (by === 0) return;
        // A sheet's scroll view starts well below the status bar, so nothing is under it there.
        const underClock = process.env.EXPO_OS === 'ios' ? Math.max(0, insets.top - top) : 0;
        const y = scrollTarget(offset.current ?? -underClock, by, underClock);
        scroll.current?.scrollTo({ y, animated: isAnimated });
      }),
    );
  const showField = (hasGrown = false) => {
    const field = TextInput.State.currentlyFocusedInput();
    if (process.env.EXPO_OS !== 'ios' || !isTyping || !field) return;
    showView(field, true, hasGrown);
  };
  // A box that grows with its words would otherwise grow out of sight. Only growth counts, so
  // something else arriving on the page does not pull a person back to the field.
  const followGrowth = () => {
    const field = TextInput.State.currentlyFocusedInput();
    field?.measureInWindow((_x, _y, _width, height) => {
      const before = typed.current;
      typed.current = { field, height };
      if (before?.field === field && height > before.height) showField(true);
    });
  };
  // iOS scrolls to the field too, flush with the edge, which cuts its focus ring: once it has finished, ask again.
  const showSettled = useEffectEvent(() => showField());
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => showSettled());
    return () => subscription.remove();
  }, []);
  const scrollProps = {
    ref: scroll,
    onLayout: () => showField(),
    onContentSizeChange: followGrowth,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  };
  return { scrollProps, showView };
}

/** Only the field kept in sight. Spread it onto the ScrollView. */
export const useFieldInView = (isTyping: boolean) => useScrollIntoView(isTyping).scrollProps;
