import { ScreenState } from '@/features/ui/ScreenState';
import { isOffline } from '@/lib/network';

interface LoadProblemProps {
  error: Error;
  /** "Couldn’t load materials". Not used offline, where the cause is the news. */
  title: string;
  onRetry: () => void;
}

/** Nothing could be loaded: the design's offline screen, or the same layout with the server's words. */
export function LoadProblem({ error, title, onRetry }: LoadProblemProps) {
  const isUnsent = isOffline(error);
  return (
    <ScreenState
      kind={isUnsent ? 'offline' : 'error'}
      title={isUnsent ? 'You seem to be offline' : title}
      message={isUnsent ? 'Check your connection and try again.' : error.message}
      action={{ label: 'Try again', onPress: onRetry }}
    />
  );
}
