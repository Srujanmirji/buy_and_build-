import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Space for the phone's own bar at the bottom of a scrolling screen without a
 * tab bar: add it to the content's `paddingBottom`. Android only. iPhone's
 * scroll views inset themselves, and inside the tabs the tab bar already does it.
 */
export function useBottomInset(): number {
  const { bottom } = useSafeAreaInsets();
  return process.env.EXPO_OS === 'android' ? bottom : 0;
}
