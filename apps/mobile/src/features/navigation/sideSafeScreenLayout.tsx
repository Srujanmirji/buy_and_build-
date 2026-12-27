import { useMemo, type ReactElement, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { ScreenGuard } from '@/features/errors/ScreenGuard';
import { SessionGate } from '@/features/session/SessionGate';
import { FreshOnTextSize } from '@/features/ui/FreshOnTextSize';
import { needsAccount } from '@/lib/routeGuard';
import { themeOfRoute } from '@/lib/sectionTheme';
import { SectionTheme, useColors } from '@/lib/useColors';

/** Screens whose photo runs edge to edge; they inset their own words and buttons. */
const FULL_BLEED = new Set(['index', 'properties/[code]']);
/** Tabs' first screens that need an account; they have nothing to go back to. */
const TAB_SCREENS = new Set(['sell/index', 'orders/index']);
/** These hold a stack of screens of their own. */
const isStack = (name: string) => name.startsWith('(') || name === 'requirements';
/** The photo viewer draws its own chrome. */
const isUntouched = (name: string) => name === 'photos/[code]';

function SideSafeArea({ children }: { children: ReactNode }) {
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  // The sides are padded here, so a header or footer inside must not pad for them again.
  // The same object until a number changes: a screen that reads the insets and sets its own
  // header options would otherwise draw this again, get new insets, and never stop.
  const inner = useMemo(() => ({ top, bottom, left: 0, right: 0 }), [top, bottom]);
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: c.surface }]}>
      <SafeAreaInsetsContext.Provider value={inner}>{children}</SafeAreaInsetsContext.Provider>
    </SafeAreaView>
  );
}

/**
 * `screenLayout` for every native stack. On the iPhone Duo iOS stands the tab
 * bar and the status bar down one side of the screen, so content has to keep
 * clear of the left and right safe area. Both are zero on an upright iPhone.
 * A screen that needs an account also waits here for an unchecked sign-in, and
 * one that breaks is caught here. Its section's colours start here too.
 */
export function sideSafeScreenLayout(props: { children: ReactElement; route: { name: string } }) {
  const theme = themeOfRoute(props.route.name);
  const page = safeScreen(props);
  // A screen that belongs to no section wears what is around it.
  return theme ? <SectionTheme.Provider value={theme}>{page}</SectionTheme.Provider> : page;
}

function safeScreen({
  children: screen,
  route,
}: {
  children: ReactElement;
  route: { name: string };
}) {
  const children = (
    <ScreenGuard path={route.name}>
      {needsAccount(route.name) ? (
        <SessionGate isTab={TAB_SCREENS.has(route.name)}>{screen}</SessionGate>
      ) : (
        screen
      )}
    </ScreenGuard>
  );
  if (process.env.EXPO_OS !== 'ios') return children;
  // Never fresh around a stack: that would throw away the screens open inside it.
  if (isStack(route.name)) return withSides(route.name, children);
  return <FreshOnTextSize>{withSides(route.name, children)}</FreshOnTextSize>;
}

function withSides(name: string, children: ReactElement): ReactElement {
  if (name.startsWith('(') || isUntouched(name)) return children;
  // The nested provider measures this screen itself. The drawn tab bar floats over it: see useTabBarSpace.
  if (FULL_BLEED.has(name)) return <SafeAreaProvider>{children}</SafeAreaProvider>;
  return <SideSafeArea>{children}</SideSafeArea>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
