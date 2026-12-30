import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { reportError } from '@/lib/reportError';
import { SchemeContext } from '@/lib/useColors';
import { CrashPanel } from './CrashPanel';

/** The last net, for a crash in the root layout itself; `ScreenGuard` catches a screen's. */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const isDark = useColorScheme() === 'dark';
  useEffect(() => {
    // It may have broken before the first screen was drawn.
    SplashScreen.hide();
    reportError(error);
  }, [error]);

  return (
    <SchemeContext.Provider value={isDark ? 'dark' : 'light'}>
      <CrashPanel onRetry={() => void retry()} />
    </SchemeContext.Provider>
  );
}
