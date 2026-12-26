import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { LogoLoader } from '@/features/welcome/LogoLoader';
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
  if (isRestoring) return <LogoLoader label="Checking your sign-in" />;
  if (uncheckedReason === null) return children;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
    >
      <ScreenHeader title="Sign-in" leading={isTab ? undefined : 'back'} />
      <SessionUnchecked />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 } });
