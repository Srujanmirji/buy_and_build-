import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';

/**
 * The Services Search tab. Search itself is ANDROID.md task 3.5; until then
 * this points to the list, which already filters by trade. Must not ship as
 * is (App Review 2.1).
 */
export default function ServicesSearch() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Search' }} />
      <ScreenState
        kind="empty"
        title="Find a pro by trade"
        message="Architects, contractors, electricians and plumbers are listed by trade on the Services home."
        action={{ label: 'See pros near you', onPress: () => router.navigate('/services') }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 } });
