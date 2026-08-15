import { useEffect } from 'react';
import { ErrorState } from './ErrorState';

export function NotFound() {
  useEffect(() => {
    document.title = 'Page not found — Buy N Build';
  }, []);

  return <ErrorState kind="not_found" />;
}
