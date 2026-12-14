import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';

/**
 * After a business is listed from sell/service. Properties have their own
 * after-post screen in the posting wizard (features/estate/post/PostDone).
 */
export default function Posted() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code?: string }>();

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: '' }} />
      <StatusPill label="Live" tone="success" />
      <Text style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
        Your business is listed
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>
        People looking for your kind of work can find it now. We review every listing and tell you if anything needs changing.
      </Text>
      {code ? <Text style={[textStyles.footnote, { color: c.muted }]} selectable>Listing {code}</Text> : null}
      <View style={styles.buttons}>
        {code ? <Button label="View your business" onPress={() => router.dismissTo(`/services/${code}`)} /> : null}
        <Button label="Go to Sell" variant="secondary" onPress={() => router.dismissTo('/sell')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 12 },
  buttons: { gap: 10, marginTop: 12 },
});
