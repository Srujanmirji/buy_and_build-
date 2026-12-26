import { StyleSheet, View } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';
import { TIMEOUT_MESSAGE, isOffline } from '@/lib/network';

function words(error: Error): { kind: 'offline' | 'error'; title: string; message: string } {
  const message = 'Check your connection and try again.';
  if (isOffline(error)) return { kind: 'offline', title: 'You seem to be offline', message };
  if (error.message === TIMEOUT_MESSAGE)
    return { kind: 'error', title: 'This is taking too long', message };
  return { kind: 'error', title: 'Couldn’t load businesses', message: error.message };
}

/** Services' Home with nothing to show, under its own header: what went wrong and Try again. */
export function ServicesProblem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <View style={styles.box}>
      <ScreenState {...words(error)} action={{ label: 'Try again', onPress: onRetry }} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingTop: 16 },
});
