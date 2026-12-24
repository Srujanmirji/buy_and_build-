import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { useSession } from '@/lib/sessionContext';
import { SessionUnchecked } from './SessionUnchecked';

/** Around every screen that means nothing without an account (`needsAccount`): the screen, or why it can't be shown yet. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { isRestoring, uncheckedReason } = useSession();
  if (!isRestoring && uncheckedReason === null) return children;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.page, isRestoring && styles.loading]}>
      {isRestoring ? <LoadingSkeleton label="Checking your sign-in" variant="row" count={3} /> : <SessionUnchecked />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 }, loading: { padding: 20 } });
