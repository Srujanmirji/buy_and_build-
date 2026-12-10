import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';

/**
 * "Your property is live" (end of screen 8). An owner's listing is live now and
 * checked after; an agent's or builder's waits for approval (`waiting=1`), so
 * it says that instead, and offers no link to a page buyers cannot see yet.
 */
export default function Posted() {
  const c = useColors();
  const { code, missing, waiting } = useLocalSearchParams<{ code?: string; missing?: string; waiting?: string }>();
  const missingCount = Number(missing) || 0;
  const isWaiting = waiting === '1';

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: '' }} />
      <StatusPill label={isWaiting ? 'Waiting for approval' : 'Live'} tone={isWaiting ? 'warning' : 'success'} />
      <Text style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
        {isWaiting ? 'Your property is waiting for approval' : 'Your property is live'}
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>
        {isWaiting
          ? 'Our team checks listings from agents and builders before buyers can see them. We will tell you when it goes live.'
          : 'Buyers can see it now. We review every listing and tell you if anything needs changing.'}
      </Text>
      {missingCount > 0 ? (
        <Text style={[textStyles.body, { color: c.warning }]}>
          {missingCount === 1 ? 'One photo' : `${missingCount} photos`} didn&apos;t upload. Add them from your listing on the website.
        </Text>
      ) : null}
      {code ? <Text style={[textStyles.footnote, { color: c.muted }]} selectable>Listing {code}</Text> : null}
      <View style={styles.buttons}>
        {code && !isWaiting ? <Button label="View listing" onPress={() => router.dismissTo(`/properties/${code}`)} /> : null}
        <Button label="Go to my listings" variant="secondary" onPress={() => router.dismissTo('/sell/listings')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 12 },
  buttons: { gap: 10, marginTop: 12 },
});
