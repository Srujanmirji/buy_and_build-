import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';

/** An old or mistyped link: the app's own page, instead of the router's developer one. */
export default function NotFound() {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: '' }} />
      <ScreenState
        kind="empty"
        title="We can’t find that page"
        message="The link may be old, or mistyped."
        action={{ label: 'Go to Home', onPress: () => router.replace('/') }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 } });
