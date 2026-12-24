import { ScreenState } from '@/features/ui/ScreenState';
import type { SectionTone } from '@/features/ui/tone';
import { isOffline } from '@/lib/network';

interface LoadFailedProps {
  error: Error;
  /** What did not load: "Couldn’t load businesses". */
  title: string;
  /** Better words than the error's own, when the caller has them. */
  message?: string;
  onRetry: () => void;
  /** The section's colour. */
  tone?: SectionTone;
  /** A white house, on a section home's own colour. */
  isOnColour?: boolean;
}

/** Nothing could be loaded: the Offline design when the phone never reached the server, otherwise the server's reason. */
export function LoadFailed({
  error,
  title,
  message = error.message,
  onRetry,
  tone,
  isOnColour,
}: LoadFailedProps) {
  const isUnsent = isOffline(error);
  return (
    <ScreenState
      tone={tone}
      isOnColour={isOnColour}
      kind={isUnsent ? 'offline' : 'error'}
      title={isUnsent ? 'You seem to be offline' : title}
      message={isUnsent ? 'Check your connection and try again.' : message}
      action={{ label: 'Try again', onPress: onRetry }}
    />
  );
}
