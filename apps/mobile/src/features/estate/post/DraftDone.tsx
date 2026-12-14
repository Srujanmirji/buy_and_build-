import type { RefObject } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';

/** Past the last step the app asks: the draft is saved, and the review and posting come next (M5). */
export function DraftDone({ headingRef, onChange }: { headingRef: RefObject<Text | null>; onChange: () => void }) {
  const c = useColors();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
      <StatusPill label="Draft saved" tone="success" />
      <Text ref={headingRef} style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
        Your draft is saved
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>
        What you are listing, where it is, its details, price, photos and amenities are saved to your account. The review
        and posting are coming to the app soon. Until then you can post it from the website, where it is waiting.
      </Text>
      <Text style={[textStyles.footnote, { color: c.muted }]}>It shows as a draft in My listings. Nobody else can see it.</Text>
      <View style={styles.actions}>
        <Button label="Done" onPress={() => router.back()} />
        <Button label="Change my answers" variant="secondary" onPress={onChange} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 20, paddingBottom: 32 },
  actions: { gap: 12 },
});
