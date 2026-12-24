import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { colors, radius, textStyles } from '@/lib/theme';

/**
 * The listing's walk-through, played in place. Nothing plays until asked:
 * a property page that starts a video on its own spends the buyer's data.
 * The API serves byte ranges, so it streams rather than downloading first.
 * A video that will not load (a moderator removed it, or the connection dropped)
 * says so in neutral words and offers a retry, instead of a black frame.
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
      <View style={[styles.gone, { backgroundColor: c.surfaceDim }]}>
        <Text style={[textStyles.subheadline, { color: c.muted }]} accessibilityRole="alert">
          This video can&apos;t be played right now.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try playing the video again"
          style={styles.retry}
          onPress={() => {
            setFailed(false);
            void player.replaceAsync(uri);
          }}
        >
          <Text style={[textStyles.subheadline, { color: c.ink }]}>Try again</Text>
        </Pressable>
      </View>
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
  frame: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surface, marginTop: 14 },
  video: { width: '100%', aspectRatio: 16 / 9 },
  gone: { padding: 12, borderRadius: radius.control, overflow: 'hidden', marginTop: 14, gap: 4 },
  retry: { minHeight: 44, justifyContent: 'center' },
});
