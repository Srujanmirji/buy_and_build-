import { useColors } from '@/lib/useColors';
import { fonts } from '@/lib/theme';

/**
 * Header options shared by every native stack.
 *
 * On iPhone the bar has no background of ours: iOS draws the navigation bar
 * (Liquid Glass on iOS 26), and a colour here would paint over it. The back
 * button keeps the previous screen's title, as DESIGN.md asks.
 */
export function useStackScreenOptions() {
  const c = useColors();
  return {
    headerTintColor: c.ink,
    headerTitleStyle: { fontFamily: fonts.heading, color: c.ink },
    headerLargeTitleStyle: { fontFamily: fonts.headingBlack, color: c.ink },
    headerStyle: process.env.EXPO_OS === 'android' ? { backgroundColor: c.page } : undefined,
    headerShadowVisible: false,
    contentStyle: { backgroundColor: c.page },
  };
}
