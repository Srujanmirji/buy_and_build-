import { StyleSheet, View } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';
import { OfflineHelp } from './OfflineHelp';
import { TIMEOUT_MESSAGE, isOffline } from '@/lib/network';

export interface HomeProblemProps {
  error: Error;
  onRetry: () => void;
  /** The tab bar's room. */
  bottom: number;
}

/** Home with nothing to show: offline or failed. */
export function HomeProblem({ error, onRetry, bottom }: HomeProblemProps) {
  const action = { label: 'Try again', onPress: onRetry };
  return (
    <View style={[styles.ground, { paddingBottom: bottom }]}>
      {isOffline(error) ? (
        <>
          <ScreenState
            kind="offline"
            title="You seem to be offline"
            message="Check your connection and try again."
            action={action}
          />
          <OfflineHelp />
        </>
      ) : (
        <ScreenState
          kind="error"
          title="Couldn’t load homes"
          message={
            error.message === TIMEOUT_MESSAGE
              ? TIMEOUT_MESSAGE
              : 'Something went wrong. Try again in a moment.'
          }
          action={action}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { flexGrow: 1 },
});
