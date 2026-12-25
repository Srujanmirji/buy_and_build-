import { Component, type ErrorInfo, type ReactNode } from 'react';
import { router } from 'expo-router';
import { reportError } from '@/lib/reportError';
import { CrashPanel } from './CrashPanel';

/**
 * Around every screen of every stack. When one breaks, only that one is
 * replaced: the pages under it, the tab bar and a half-written form elsewhere
 * all live on, so Back still works.
 */
export class ScreenGuard extends Component<{ children: ReactNode; path: string }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error('Something was thrown without a reason') };
  }

  componentDidCatch(error: unknown, { componentStack }: ErrorInfo) {
    reportError(error, { path: this.props.path, componentStack: componentStack ?? undefined });
  }

  render() {
    if (this.state.error === null) return this.props.children;
    return <CrashPanel onRetry={() => this.setState({ error: null })} onHome={() => router.dismissTo('/')} />;
  }
}
