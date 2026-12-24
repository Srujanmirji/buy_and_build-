import { useEffect } from 'react';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { reportError } from '@/lib/reportError';
import { CrashPanel } from './CrashPanel';

/** The last net, for a crash in the root layout itself; `ScreenGuard` catches a screen's. */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    // It may have broken before the first screen was drawn.
    SplashScreen.hide();
    reportError(error);
  }, [error]);

  return <CrashPanel onRetry={() => void retry()} />;
}
