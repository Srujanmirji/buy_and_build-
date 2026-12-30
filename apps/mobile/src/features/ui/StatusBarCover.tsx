import { useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeaderStatusBar } from '@/features/ui/HeaderStatusBar';
import { useColors } from '@/lib/useColors';

/** For a page that opens on a photo: the cover waits until the photo has moved. `scrolling` goes on the scroll view. A new `page` opens at its top again. */
export function useScrolled(page = '') {
  const [isScrolled, setScrolled] = useState(false);
  const [shownPage, setShownPage] = useState(page);
  if (page !== shownPage) {
    setShownPage(page);
    setScrolled(false);
  }
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setScrolled(event.nativeEvent.contentOffset.y > 8);
  return { isScrolled, scrolling: { onScroll, scrollEventThrottle: 32 } };
}

/** Once a page scrolls, its words would run under the clock and battery: this hides them there. It also sets the clock for its own colour, which an orange top may have left dark. Goes after the ScrollView. */
export function StatusBarCover({
  isShown = true,
  isPale = false,
}: {
  isShown?: boolean;
  isPale?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return isShown ? (
    <>
      <HeaderStatusBar isPale={isPale} />
      <View
        style={[styles.cover, { height: insets.top, backgroundColor: isPale ? c.tint : c.header }]}
      />
    </>
  ) : null;
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
});
