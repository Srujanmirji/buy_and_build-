import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { useSession } from '@/lib/sessionContext';
import { SessionUnchecked } from './SessionUnchecked';

interface SessionGateProps {
  /** A tab's first screen, which has nothing to go back to. */
  isTab?: boolean;
  children: ReactNode;
}

/** Around every screen that means nothing without an account (`needsAccount`): the screen, or why it can't be shown yet. */
export function SessionGate({ isTab = false, children }: SessionGateProps) {
  const { isRestoring, uncheckedReason } = useSession();
  if (!isRestoring && uncheckedReason === null) return children;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <ScreenHeader leading={isTab ? undefined : 'back'} />
      {isRestoring ? (
        <View style={styles.loading}>
          <LoadingSkeleton label="Checking your sign-in" variant="row" count={3} />
        </View>
      ) : (
        <SessionUnchecked />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 }, loading: { padding: 20 } });
