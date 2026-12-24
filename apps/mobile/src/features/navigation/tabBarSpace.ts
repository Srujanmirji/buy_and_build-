import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tabBarSpace } from './barMetrics';
import { USE_SYSTEM_TAB_BAR } from './tabs';

/** Kept between the last thing on a tab's page and the room `useTabBarSpace` leaves. */
export const PAGE_END = 14;

/**
 * The `paddingBottom` a tab screen's scroll content needs to clear the floating
 * tab bar. Zero with the system bar, which makes its own room.
 */
export function useTabBarSpace(): number {
  const { bottom } = useSafeAreaInsets();
  return USE_SYSTEM_TAB_BAR ? 0 : tabBarSpace(bottom, process.env.EXPO_OS);
}
