import type { RefObject } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { notUploaded } from '@buybuild/utils/listing-form/post-health';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';

interface EditDoneProps {
  headingRef: RefObject<Text | null>;
  /** What the save did: the website's words, from the server's own answer. */
  notice: string;
  /** A video picked while editing did not go up. */
  isVideoFailed: boolean;
  /** Why the video can never go up (storage full, too large); the Try again button is not offered then. */
  videoRefusal?: string | null;
  isRetrying: boolean;
  onRetry: () => void;
}

/** After the last step of an edit: what was saved, and the way back to My listings. */
export function EditDone({ headingRef, notice, isVideoFailed, videoRefusal = null, isRetrying, onRetry }: EditDoneProps) {
  const c = useColors();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
      <Text ref={headingRef} style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
        Changes saved
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
        {notice}
      </Text>
      {isVideoFailed ? (
        <View style={[styles.warning, { backgroundColor: c.warningPale }]}>
          <Text style={[textStyles.subheadline, { color: c.ink }]} accessibilityRole="alert">
            {videoRefusal ?? notUploaded({ photos: 0, floorPlans: 0, media: ['video'] })}
          </Text>
          {videoRefusal ? null : (
            <Button label={isRetrying ? 'Uploading the video' : 'Try again'} variant="secondary" onPress={onRetry} isLoading={isRetrying} disabled={isRetrying} />
          )}
        </View>
      ) : null}
      <Button label="Back to my listings" onPress={() => router.dismissTo('/sell/listings')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, paddingBottom: 40 },
  warning: { padding: 12, gap: 8, borderRadius: radius.card },
});
