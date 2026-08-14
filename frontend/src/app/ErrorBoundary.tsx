import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from './ErrorState';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

/**
 * Last line of defence, wrapping the whole app.
 *
 * The router has its own error element for anything thrown inside a route;
 * this catches what happens outside one — the router itself failing, or a
 * crash in the shell. Still a class component because React has no hook
 * equivalent of componentDidCatch.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // TODO: forward to error reporting once Sentry (or equivalent) is wired.
  }

  public handleReset = (): void => {
    this.setState({ hasError: false, error: undefined });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        // Supplies the <main> landmark that AppShell would normally provide —
        // this boundary sits outside it, so nothing else will.
        <main id="main-content">
          <ErrorState
            kind="unknown"
            onRetry={this.handleReset}
            // Only in dev: a production message can carry internal paths or IDs.
            detail={import.meta.env.DEV ? this.state.error?.message : undefined}
          />
        </main>
      );
    }

    return this.props.children;
  }
}
