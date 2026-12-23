import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SessionGate } from '@/features/session/SessionGate';
import { needsAccount } from '@/lib/routeGuard';
import { useColors } from '@/lib/useColors';

/** Screens whose photo runs edge to edge; they inset their own words and buttons. */
const FULL_BLEED = new Set(['index', 'properties/[code]']);
/** Route groups hold screens of their own, and the photo viewer draws its own chrome. */
const isUntouched = (name: string) => name.startsWith('(') || name === 'photos/[code]';

function SideSafeArea({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: c.page }]}>
      {children}
    </SafeAreaView>
  );
}

/**
 * `screenLayout` for every native stack. On the iPhone Duo iOS stands the tab
 * bar and the status bar down one side of the screen, so content has to keep
 * clear of the left and right safe area. Both are zero on an upright iPhone.
 * A screen that needs an account also waits here for an unchecked sign-in.
 */
export function sideSafeScreenLayout({ children: screen, route }: { children: ReactElement; route: { name: string } }) {
  const children = needsAccount(route.name) ? <SessionGate>{screen}</SessionGate> : screen;
  if (process.env.EXPO_OS !== 'ios' || isUntouched(route.name)) return children;
  // The nested provider measures this screen, so the tab bar is in its insets.
  if (FULL_BLEED.has(route.name)) return <SafeAreaProvider>{children}</SafeAreaProvider>;
  return <SideSafeArea>{children}</SideSafeArea>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
