import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { SavedSearchList } from '@/features/estate/SavedSearchList';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';

/**
 * The Saved tab (screen 12). Saved searches for now; the saved homes
 * shortlist joins it in task 1.8. Saving needs an account, browsing doesn't,
 * so signed out it asks rather than redirecting (App Review 5.1.1(v)).
 */
export default function Saved() {
  const { user, isRestoring } = useSession();

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Saved' }} />
      {isRestoring ? null : user ? (
        <SavedSearchList />
      ) : (
        <ScreenState
          kind="empty"
          title="Sign in to see what you saved"
          message="Saved searches live on your account, so they are the same here and on the website."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsaved') }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20 },
});
