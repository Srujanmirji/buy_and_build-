import type { ReactNode } from 'react';
import { Stack } from 'expo-router';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';

interface TabStackProps {
  /** The screen the tab opens on: the same one as in the layout's `unstable_settings`. */
  anchor: string;
  /** Screens that need options before they draw. Their order does not matter. */
  children?: ReactNode;
}

/**
 * The stack inside one tab, for every tab layout. `unstable_settings` alone
 * only covers links: without `initialRouteName`, a tapped tab opens on
 * whichever screen its stack names first. That once made Search and Saved open
 * Notifications; tabStacks.test.ts keeps it from coming back.
 */
export function TabStack({ anchor, children }: TabStackProps) {
  return (
    <Stack
      initialRouteName={anchor}
      // Each screen draws its own header; one shown first and then hidden makes the page jump.
      screenOptions={{ ...useStackScreenOptions(), headerShown: false }}
      screenLayout={sideSafeScreenLayout}
    >
      {children}
    </Stack>
  );
}
