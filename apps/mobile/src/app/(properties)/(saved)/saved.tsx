import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SavedHomes } from '@/features/estate/SavedHomes';
import { SavedSearches } from '@/features/estate/SavedSearches';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { Segmented } from '@/features/ui/Segmented';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';

type Part = 'homes' | 'searches';

const PARTS: readonly { id: Part; label: string }[] = [
  { id: 'homes', label: 'Homes' },
  { id: 'searches', label: 'Searches' },
];

/**
 * The Saved tab (screen 12): saved homes and saved searches. Which part is
 * open lives in the URL (`/saved?show=searches`). Saving needs an account,
 * browsing doesn't, so signed out it asks rather than redirecting
 * (App Review 5.1.1(v)).
 */
export default function Saved() {
  const c = useColors();
  const { user, isRestoring, uncheckedReason } = useSession();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const part: Part = show === 'searches' ? 'searches' : 'homes';

  if (isRestoring) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.signedOut}>
        <Stack.Screen options={{ title: 'Saved' }} />
        <LoadingSkeleton label="Checking your sign-in" variant="row" count={3} />
      </ScrollView>
    );
  }

  if (uncheckedReason !== null) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.signedOut}>
        <Stack.Screen options={{ title: 'Saved' }} />
        <SessionUnchecked />
      </ScrollView>
    );
  }

  if (!user) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.signedOut}>
        <Stack.Screen options={{ title: 'Saved' }} />
        <ScreenState
          kind="empty"
          title="Sign in to see what you saved"
          message="Saved homes and searches live on your account, so they are the same here and on the website."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsaved') }}
        />
      </ScrollView>
    );
  }

  const header = (
    <View style={styles.header}>
      <Segmented<Part>
        options={PARTS}
        selected={part}
        onSelect={(next) => router.setParams({ show: next })}
        accessibilityLabel="Show saved"
      />
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ title: 'Saved' }} />
      {part === 'homes' ? <SavedHomes header={header} /> : <SavedSearches header={header} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  signedOut: { flexGrow: 1, padding: 20 },
  // Bottom padding is the gap above the first row; the list pads the sides.
  header: { paddingTop: 12, paddingBottom: 12 },
});
