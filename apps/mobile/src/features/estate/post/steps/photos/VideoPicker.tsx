import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { StyleSheet, Text, View } from 'react-native';
import { videoProblem } from '@buybuild/utils/listing-form/post-video';
import { Button } from '@/features/ui/Button';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { FieldError, Note } from '../../fields';
import type { PickedVideo } from '../../publishFlow';

/** The phone may not say a file's type; its name usually does. */
function typeOf(asset: ImagePicker.ImagePickerAsset): string {
  if (asset.mimeType) return asset.mimeType;
  const name = (asset.fileName ?? asset.uri).toLowerCase();
  if (name.endsWith('.mp4')) return 'video/mp4';
  if (name.endsWith('.webm')) return 'video/webm';
  return '';
}

/**
 * One walk-through video, as the website asks on its photos step. It goes up
 * after the listing is posted, as on the website, so it is only kept here
 * until then. A voice-over is added on the website.
 */
export function VideoPicker({ video, onVideo }: { video: PickedVideo | null; onVideo: (video: PickedVideo | null) => void }) {
  const c = useColors();
  const [problem, setProblem] = useState('');

  const pick = async () => {
    setProblem('');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsMultipleSelection: false,
      // iOS hands over .mov unless asked to export; any preset but Passthrough writes an H.264 .mp4 (Android ignores it).
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    // An unknown size is measured when it is sent; the server checks it there too.
    const picked = { uri: asset.uri, type: typeOf(asset), size: asset.fileSize ?? 0 };
    const refused = videoProblem(picked);
    if (refused) setProblem(refused);
    else onVideo(picked);
  };

  return (
    <View style={styles.section}>
      <Note>A short walk-through, MP4 or WebM, up to 50MB. It goes up once your listing is posted.</Note>
      {video ? (
        <View style={styles.chosen}>
          <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>
            Video chosen{video.size > 0 ? `, ${Math.max(1, Math.round(video.size / 1024 / 1024))}MB` : ''}
          </Text>
          <TextLink label="Remove" accessibilityLabel="Remove the video" onPress={() => onVideo(null)} />
        </View>
      ) : null}
      <Button label={video ? 'Choose another video' : 'Add a video'} variant="secondary" onPress={() => void pick()} />
      <FieldError message={problem} isLive />
      <Note>A voice-over can be added to your listing on the website.</Note>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1 },
});
