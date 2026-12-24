import { ScreenState } from '@/features/ui/ScreenState';
import type { SectionTone } from '@/features/ui/tone';
import { isOffline } from '@/lib/network';

interface LoadProblemProps {
  error: Error;
  /** "Couldn’t load materials". Not used offline, where the cause is the news. */
  title: string;
  onRetry: () => void;
  tone?: SectionTone;
  /** A white house, on a section home's own colour. */
  isOnColour?: boolean;
}

/** Nothing could be loaded: the design's offline screen, or the same layout with the server's words. */
export function LoadProblem({ error, title, onRetry, tone = 'materials', isOnColour }: LoadProblemProps) {
  const isUnsent = isOffline(error);
  return (
    <ScreenState
      tone={tone}
      isOnColour={isOnColour}
      kind={isUnsent ? 'offline' : 'error'}
      title={isUnsent ? 'You seem to be offline' : title}
      message={isUnsent ? 'Check your connection and try again.' : error.message}
      action={{ label: 'Try again', onPress: onRetry }}
    />
  );
}
