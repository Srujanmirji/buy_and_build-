import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { ScreenState } from '@/features/ui/ScreenState';

/**
 * The Categories tab. The category screen itself is the Materials home's
 * work (ANDROID.md, task 3.1); until then this points to where categories
 * already are, rather than a blank page. Must not ship as is (App Review 2.1).
 */
export default function Categories() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Categories' }} />
      <ScreenState
        kind="empty"
        title="Categories are on the Materials home"
        message="Cement, steel, plywood and the rest are grouped there for now."
        action={{ label: 'Browse materials', onPress: () => router.navigate('/materials') }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 } });
