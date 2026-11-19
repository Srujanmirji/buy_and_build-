import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';

/**
 * The Interests tab: the pros you said "I'm interested" to. The list is
 * ANDROID.md task 3.5; until then it explains where interest is shown. Must
 * not ship as is (App Review 2.1).
 */
export default function Interests() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Interests' }} />
      <ScreenState
        kind="empty"
        title="No interests yet"
        message={"Tap \"I'm interested\" on a pro's profile. They see that someone is interested, never who."}
        action={{ label: 'See pros near you', onPress: () => router.navigate('/services') }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 } });
