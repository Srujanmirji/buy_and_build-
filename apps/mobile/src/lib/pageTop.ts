import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Where a page that runs under the status bar starts, for `scrollTo`. iPhone
 * insets such a page itself (`contentInsetAdjustmentBehavior`), so its top is
 * above zero: scrolling to 0 leaves the header under the clock. Give the page
 * `scrollToOverflowEnabled` too, or React Native stops the scroll at 0.
 */
export function usePageTop(): number {
  const { top } = useSafeAreaInsets();
  return process.env.EXPO_OS === 'ios' ? -top : 0;
}
