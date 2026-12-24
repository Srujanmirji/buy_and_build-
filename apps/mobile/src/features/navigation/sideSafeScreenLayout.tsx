import { useMemo, type ReactElement, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenGuard } from '@/features/errors/ScreenGuard';
import { SessionGate } from '@/features/session/SessionGate';
import { needsAccount } from '@/lib/routeGuard';
import { useColors } from '@/lib/useColors';

/** Screens whose photo runs edge to edge; they inset their own words and buttons. */
const FULL_BLEED = new Set(['index', 'properties/[code]']);
/** Route groups hold screens of their own, and the photo viewer draws its own chrome. */
const isUntouched = (name: string) => name.startsWith('(') || name === 'photos/[code]';

function SideSafeArea({ children }: { children: ReactNode }) {
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  // The sides are padded here, so a header or footer inside must not pad for them again.
  // The same object until a number changes: a screen that reads the insets and sets its own
  // header options would otherwise draw this again, get new insets, and never stop.
  const inner = useMemo(() => ({ top, bottom, left: 0, right: 0 }), [top, bottom]);
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: c.page }]}>
      <SafeAreaInsetsContext.Provider value={inner}>{children}</SafeAreaInsetsContext.Provider>
    </SafeAreaView>
  );
}

/**
 * `screenLayout` for every native stack. On the iPhone Duo iOS stands the tab
 * bar and the status bar down one side of the screen, so content has to keep
 * clear of the left and right safe area. Both are zero on an upright iPhone.
 * A screen that needs an account also waits here for an unchecked sign-in, and
 * one that breaks is caught here.
 */
export function sideSafeScreenLayout({ children: screen, route }: { children: ReactElement; route: { name: string } }) {
  const children = (
    <ScreenGuard path={route.name}>{needsAccount(route.name) ? <SessionGate isTab={route.name === 'sell/index'}>{screen}</SessionGate> : screen}</ScreenGuard>
  );
  if (process.env.EXPO_OS !== 'ios' || isUntouched(route.name)) return children;
  // The nested provider measures this screen itself. The drawn tab bar floats over it: see useTabBarSpace.
  if (FULL_BLEED.has(route.name)) return <SafeAreaProvider>{children}</SafeAreaProvider>;
  return <SideSafeArea>{children}</SideSafeArea>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
