import { StyleSheet, Text, View } from 'react-native';
import { notUploaded } from '@buybuild/utils/listing-form/post-health';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface VideoFailedProps {
  /** Why the video can never go up (storage full, too large); the Try again button is not offered then. */
  videoRefusal?: string | null;
  isRetrying: boolean;
  onRetry: () => void;
}

/** A picked video that did not go up, and the way to send it again. */
export function VideoFailed({ videoRefusal = null, isRetrying, onRetry }: VideoFailedProps) {
  const c = useColors();
  return (
    <View style={[styles.box, { backgroundColor: c.ink }]}>
      <View style={styles.line}>
        <View style={[styles.frame, { borderColor: c.onInk }]}>
          <Icon name="video" size={28} color={c.onInk} />
        </View>
        <Text style={[textStyles.heading, styles.words, { color: c.onInk }]} accessibilityRole="alert">
          {videoRefusal ?? notUploaded({ photos: 0, floorPlans: 0, media: ['video'] })}
        </Text>
      </View>
      {videoRefusal ? null : (
        <Button
          label={isRetrying ? 'Uploading the video' : 'Try again'}
          icon="refresh"
          variant="secondary"
          onPress={onRetry}
          isLoading={isRetrying}
          disabled={isRetrying}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 14, gap: 14, borderRadius: radius.tile, borderCurve: 'continuous' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  frame: {
    width: 76,
    height: 56,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.segment,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
});
