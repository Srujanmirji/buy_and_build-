import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { colors, radius, textStyles } from '@/lib/theme';

/**
 * The listing's walk-through, played in place. Nothing plays until asked:
 * a property page that starts a video on its own spends the buyer's data.
 * The API serves byte ranges, so it streams rather than downloading first.
 * A video a moderator removed answers 404: say so, instead of a black frame.
 */
export function ListingVideo({ uri, title }: { uri: string; title: string }) {
  const c = useColors();
  const player = useVideoPlayer(uri);
  const [isFailed, setFailed] = useState(false);

  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => setFailed(status === 'error'));
    return () => subscription.remove();
  }, [player]);

  if (isFailed) {
    return (
      <Text style={[textStyles.subheadline, styles.gone, { color: c.muted, backgroundColor: c.surfaceDim }]} accessibilityRole="alert">
        This video is no longer available.
      </Text>
    );
  }

  return (
    <View style={styles.frame}>
      <VideoView
        player={player}
        style={styles.video}
        nativeControls
        contentFit="contain"
        accessibilityLabel={`${title}, video`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.ink, marginTop: 14 },
  video: { width: '100%', aspectRatio: 16 / 9 },
  gone: { padding: 12, borderRadius: radius.control, overflow: 'hidden', marginTop: 14 },
});
