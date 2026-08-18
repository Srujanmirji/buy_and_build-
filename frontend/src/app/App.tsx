import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { router } from '../routes/router';
import { ErrorBoundary } from './ErrorBoundary';
import { verifyStoredSession } from '../lib/sessionStore';

export function App() {
  /**
   * Once, on load: ask the server whether the session we think we have is real.
   * Without this the app can render a signed-in header over a page that is
   * entirely "Sign in to continue".
   */
  useEffect(() => {
    void verifyStoredSession();
  }, []);

  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  );
}
