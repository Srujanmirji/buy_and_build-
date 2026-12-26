import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { videoProblem } from '@buybuild/utils/listing-form/post-video';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { FieldError, Note } from '../../fields';
import { PICK_FAILED } from '../../pickedImage';
import type { PickedVideo } from '../../publishFlow';
import type { DraftPhotos } from '../../useDraftPhotos';

interface VideoPickerProps {
  photos: DraftPhotos;
  video: PickedVideo | null;
  onVideo: (video: PickedVideo | null) => void;
}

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
 * until then. A voice-over is added on the website. The phone converts it first,
 * which holds the step (mediaHold), so a listing is not posted without it.
 */
export function VideoPicker({ photos, video, onVideo }: VideoPickerProps) {
  const c = useColors();
  const { isVideoPreparing, startVideoPick, endVideoPick, videoProblem: problem, setVideoProblem: setProblem } = photos;
  const say = (message: string) => {
    setProblem(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const pick = async () => {
    setProblem('');
    const isWanted = startVideoPick();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsMultipleSelection: false,
        // iOS hands over .mov unless asked to export; any preset but Passthrough writes an H.264 .mp4 (Android ignores it).
        videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
      });
      if (!isWanted()) return;
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset) return;
      // An unknown size is measured when it is sent; the server checks it there too.
      const picked = { uri: asset.uri, type: typeOf(asset), size: asset.fileSize ?? 0 };
      const refused = videoProblem(picked);
      if (refused) say(refused);
      else onVideo(picked);
    } catch {
      if (isWanted()) say(PICK_FAILED);
    } finally {
      if (isWanted()) endVideoPick();
    }
  };

  const size = video && video.size > 0 ? `, ${Math.max(1, Math.round(video.size / 1024 / 1024))}MB` : '';
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <View style={[styles.circle, { backgroundColor: c.tint }]}>
          <Icon name="video" size={21} color={c.ink} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{video ? `Video chosen${size}` : 'A walk through the home'}</Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>It goes up after you post</Text>
        </View>
        <Button
          label={video ? 'Change' : 'Add video'}
          accessibilityLabel={isVideoPreparing ? 'Preparing the video' : video ? 'Choose another video' : 'Add a video'}
          size="small"
          variant="soft"
          onPress={() => void pick()}
          isLoading={isVideoPreparing}
        />
      </View>
      {video ? <TextLink label="Remove" accessibilityLabel="Remove the video" onPress={() => onVideo(null)} /> : null}
      {isVideoPreparing ? <TextLink label="Carry on without this video" onPress={endVideoPick} /> : null}
      <FieldError message={problem} isLive />
      <Note>MP4 or WebM, up to 50MB. A voice-over can be added on the website.</Note>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
});
