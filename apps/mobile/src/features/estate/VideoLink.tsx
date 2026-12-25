import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, scale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';

const FAILED = 'Couldn’t open the video. Try again.';

/**
 * The owner's YouTube video: a tap leaves the app for YouTube (or the browser).
 * `url` must be `youtubeLink`'s, so nothing else is ever opened. The picture is
 * the listing's own, so nothing is fetched from YouTube before the tap.
 */
export function VideoLink({
  url,
  photo,
  poster,
}: {
  url: string;
  photo: PhotoSource;
  poster: string;
}) {
  const c = useColors();
  const [hasFailed, setFailed] = useState(false);
  useAnnounce(hasFailed ? FAILED : '');

  const open = () => {
    setFailed(false);
    Linking.openURL(url).catch(() => setFailed(true));
  };

  return (
    <View style={styles.block}>
      <Pressable
        onPress={open}
        accessibilityRole="link"
        accessibilityLabel="Video walkthrough, opens in YouTube"
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <Photo source={photo} emptyColor={c.propertiesPale} fallbackIcon="video" emptyTop={40} />
        <View style={styles.middle}>
          <View style={[styles.play, { backgroundColor: c.overPhoto }]}>
            <Icon name="play" size={46} color={c.ink} />
          </View>
        </View>
        <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
          <View style={styles.words}>
            <Text style={[textStyles.heading, { color: c.ink }]}>Video walkthrough</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>Opens in YouTube</Text>
          </View>
          <Icon name="external" size={22} color={c.ink} />
        </View>
      </Pressable>
      {hasFailed ? (
        <Text style={[textStyles.note, { color: c.danger }]} accessibilityLiveRegion="polite">
          {FAILED}
        </Text>
      ) : null}
      <Text style={[textStyles.note, { color: c.muted }]}>{`The ${poster} added this link.`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  // In the flow, so large text makes the card taller instead of covering the picture's button.
  card: {
    minHeight: 392 * scale,
    padding: 10,
    gap: 10,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
  pressed: { opacity: 0.75 },
});
