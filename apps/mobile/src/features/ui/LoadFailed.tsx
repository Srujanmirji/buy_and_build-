import { ScreenState } from '@/features/ui/ScreenState';
import { isOffline } from '@/lib/network';

interface LoadFailedProps {
  error: Error;
  /** What did not load: "Couldn’t load businesses". */
  title: string;
  /** Better words than the error's own, when the caller has them. */
  message?: string;
  onRetry: () => void;
}

/** Nothing could be loaded: the Offline design when the phone never reached the server, otherwise the server's reason. */
export function LoadFailed({
  error,
  title,
  message = error.message,
  onRetry,
}: LoadFailedProps) {
  const isUnsent = isOffline(error);
  return (
    <ScreenState
      kind={isUnsent ? 'offline' : 'error'}
      title={isUnsent ? 'You seem to be offline' : title}
      message={isUnsent ? 'Check your connection and try again.' : message}
      action={{ label: 'Try again', onPress: onRetry }}
    />
  );
}
