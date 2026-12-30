import { StyleSheet, Text, View } from 'react-native';
import { notUploaded } from '@buybuild/utils/listing-form/post-health';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { UploadProgress } from '@/features/ui/UploadProgress';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { Block } from './parts';

export interface VideoFailedProps {
  /** Why the video can never go up (storage full, too large); the Try again button is not offered then. */
  videoRefusal?: string | null;
  isRetrying: boolean;
  onRetry: () => void;
  /** How far the retry has got, once it is sending. */
  percent: number | null;
  onCancel: () => void;
}

/** A picked video that did not go up, and the way to send it again. */
export function VideoFailed({ videoRefusal = null, isRetrying, onRetry, percent, onCancel }: VideoFailedProps) {
  const c = useColors();
  const message = videoRefusal ?? notUploaded({ photos: 0, floorPlans: 0, media: ['video'] });
  useAnnounce(message);
  return (
    <Block>
      <View style={styles.line}>
        <View style={[styles.frame, { borderColor: c.danger }]}>
          <Icon name="video" size={28} color={c.danger} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {message}
          </Text>
          {videoRefusal ? null : <Text style={[textStyles.caption, { color: c.muted }]}>Your video is still on this phone.</Text>}
        </View>
      </View>
      {videoRefusal ? null : (
        <View style={styles.again}>
          <Button label={isRetrying ? 'Uploading the video' : 'Try again'} icon="refresh" onPress={onRetry} isLoading={isRetrying} disabled={isRetrying} />
          {isRetrying && percent !== null ? <UploadProgress percent={percent} onCancel={onCancel} /> : null}
          <Text style={[textStyles.caption, styles.stay, { color: c.muted }]}>Stay on this page until it finishes.</Text>
        </View>
      )}
    </Block>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  frame: { width: 84, height: 64, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
  again: { gap: 10 },
  stay: { textAlign: 'center' },
});
