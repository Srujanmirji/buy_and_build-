import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '@/lib/theme';

/**
 * The listing's walk-through, played in place. Nothing plays until asked:
 * a property page that starts a video on its own spends the buyer's data.
 * The API serves byte ranges, so it streams rather than downloading first.
 */
export function ListingVideo({ uri, title }: { uri: string; title: string }) {
  const player = useVideoPlayer(uri);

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
});
