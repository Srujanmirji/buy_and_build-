import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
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
      <View>
        <Text style={[textStyles.body, { color: c.inkSoft }]} accessibilityRole="alert">
          This video can&apos;t be played right now.
        </Text>
        <TextLink
          label="Try again"
          accessibilityLabel="Try playing the video again"
          onPress={() => {
            setFailed(false);
            void player.replaceAsync(uri);
          }}
        />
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
  frame: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surface },
  video: { width: '100%', aspectRatio: 16 / 9 },
});
