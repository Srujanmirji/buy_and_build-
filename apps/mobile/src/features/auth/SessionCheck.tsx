import { StyleSheet, View } from 'react-native';
import { NoteLine } from '@/features/account/NoteLine';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { pageEdge } from '@/lib/theme';

export interface SessionCheckProps {
  /** Why the saved sign-in could not be checked, from the session: "You seem to be offline. …". */
  reason: string | null;
  isChecking: boolean;
  onTryAgain: () => void;
  onSignOut: () => void;
}

/** "We could not check your sign-in". Never offers Sign in, because nobody was signed out. */
export function SessionCheck({ reason, isChecking, onTryAgain, onSignOut }: SessionCheckProps) {
  return (
    <View style={styles.page}>
      <OverlapCard>
        <HousePanel
          isAlert
          icon="key"
          title="We could not check your sign-in"
          message={`Your sign-in is still saved on this phone. ${reason ?? ''}`.trim()}
        >
          <Button label={isChecking ? 'Checking…' : 'Try again'} onPress={onTryAgain} isLoading={isChecking} />
          <Button label="Sign out" variant="secondary" onPress={onSignOut} />
        </HousePanel>
      </OverlapCard>
      <NoteLine icon="info" text="Try again before you sign out. You may not need a new code." />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignSelf: 'stretch', paddingHorizontal: pageEdge, paddingBottom: 16, gap: 12 },
});
