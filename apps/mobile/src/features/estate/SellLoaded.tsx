import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { RefreshError } from './RefreshError';

/** The loading and error states of one section of the Sell tab. */

export function Problem({ what, message, onRetry }: { what: string; message: string; onRetry: () => void }) {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.body, styles.content, { color: c.ink }]} accessibilityRole="alert">
        {`Couldn’t load your ${what}. ${message}`}
      </Text>
      <TextLink label="Try again" variant="strong" onPress={onRetry} />
    </View>
  );
}

interface LoadedProps {
  query: { data?: unknown; error: Error | null; isPending: boolean; refetch: () => Promise<unknown> };
  /** "leads", as in "Loading your leads". */
  what: string;
  skeletons: number;
  children: ReactNode;
}

/** One section's loading and error states. Plain words, not a full-screen state: the rest of the page still works. */
export function Loaded({ query, what, skeletons, children }: LoadedProps) {
  const retry = () => void query.refetch();
  if (query.isPending) {
    return (
      <View style={styles.content}>
        <LoadingSkeleton label={`Loading your ${what}`} variant="row" count={skeletons} />
      </View>
    );
  }
  if (query.error && query.data === undefined) {
    return <Problem what={what} message={query.error.message} onRetry={retry} />;
  }
  return (
    <View style={styles.content}>
      {query.error ? <RefreshError message={query.error.message} onRetry={retry} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { marginTop: 12 },
});
