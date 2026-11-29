import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';

/**
 * "Your property is live" (end of screen 8). Says live now, checked after,
 * rather than "submitted for review": a queue that does not exist is a worse
 * promise than the truth.
 */
export default function Posted() {
  const c = useColors();
  const { code, missing } = useLocalSearchParams<{ code?: string; missing?: string }>();
  const missingCount = Number(missing) || 0;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: '' }} />
      <StatusPill label="Live" tone="success" />
      <Text style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
        Your property is live
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>
        Buyers can see it now. We review every listing and tell you if anything needs changing.
      </Text>
      {missingCount > 0 ? (
        <Text style={[textStyles.body, { color: c.warning }]}>
          {missingCount === 1 ? 'One photo' : `${missingCount} photos`} didn&apos;t upload. Add them from your listing on the website.
        </Text>
      ) : null}
      {code ? <Text style={[textStyles.footnote, { color: c.muted }]} selectable>Listing {code}</Text> : null}
      <View style={styles.buttons}>
        {code ? <Button label="View listing" onPress={() => router.dismissTo(`/properties/${code}`)} /> : null}
        <Button label="Go to my listings" variant="secondary" onPress={() => router.dismissTo('/sell/listings')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 12 },
  buttons: { gap: 10, marginTop: 12 },
});
