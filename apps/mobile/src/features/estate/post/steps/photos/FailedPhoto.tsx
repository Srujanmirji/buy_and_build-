import type { Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';
import { PHOTO_TAG_NAMES, sourceOf } from './photoSource';

interface FailedPhotoProps {
  photo: QueuedPhoto;
  /** "Photo 4" or "Floor plan 2". */
  name: string;
  isBusy: boolean;
  token: string | null;
  onRetry: () => void;
  onRemove: () => void;
  /** On the words that say what went wrong, so a screen reader can land there. */
  ref: Ref<View>;
}

/** A photo that did not go up (PostErrors): first, large, with why and what to do about it. */
export function FailedPhoto({ photo, name, isBusy, token, onRetry, onRemove, ref }: FailedPhotoProps) {
  const c = useColors();
  const { source, headers } = sourceOf(photo, token);
  const upload = photoTile(photo);
  const tag = photo.tag ? PHOTO_TAG_NAMES[photo.tag].toLowerCase() : '';
  const noun = photo.kind === 'photo' ? 'photo' : 'floor plan';
  const heading = `This ${noun} ${upload.state === 'too_large' ? 'is too large' : 'did not go up'}`;

  return (
    <View style={[styles.card, { borderColor: c.danger, backgroundColor: c.page }]}>
      <View style={[styles.photo, { backgroundColor: c.raised }]}>
        <Photo source={source} headers={headers} isPaper={photo.kind === 'floor_plan'} />
        <View style={styles.label}>
          <PhotoLabel label={[name, tag].filter(Boolean).join(', ')} />
        </View>
      </View>
      <View style={styles.body}>
        <View ref={ref} accessible accessibilityRole="alert" style={styles.words}>
          <View style={styles.heading}>
            <Icon name="warning" size={24} color={c.danger} />
            <Text style={[textStyles.heading, styles.grow, { color: c.danger }]}>{heading}</Text>
          </View>
          {upload.reason ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{upload.reason}</Text> : null}
        </View>
        <View style={styles.actions}>
          {upload.canRetry ? (
            <View style={styles.grow}>
              <Button label="Try again" variant="dark" onPress={onRetry} disabled={isBusy} accessibilityHint={`Uploads ${name.toLowerCase()} again`} />
            </View>
          ) : null}
          <View style={styles.grow}>
            <Button label="Remove" variant="destructive" onPress={onRemove} disabled={isBusy} accessibilityHint={`Removes ${name.toLowerCase()}`} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  photo: { height: 204 },
  label: { position: 'absolute', top: 10, left: 10, right: 10 },
  body: { padding: 14, gap: 14 },
  words: { gap: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10 },
});
