import type { Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';
import { sourceOf } from './photoSource';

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
  const tag = photo.tag ? PHOTO_TAG_LABELS[photo.tag].toLowerCase() : '';
  const noun = photo.kind === 'photo' ? 'photo' : 'floor plan';
  const heading = `This ${noun} ${upload.state === 'too_large' ? 'is too large' : 'did not upload'}`;

  return (
    <View style={[styles.card, { borderColor: c.danger, backgroundColor: c.page }]}>
      <View style={[styles.photo, { backgroundColor: c.raised }]}>
        <Photo source={source} headers={headers} />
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
          {upload.reason ? <Text style={[textStyles.note, { color: c.ink }]}>{upload.reason}</Text> : null}
        </View>
        <View style={styles.actions}>
          {upload.canRetry ? (
            <View style={styles.grow}>
              <Button label="Retry" variant="secondary" icon="refresh" onPress={onRetry} disabled={isBusy} accessibilityHint={`Uploads ${name.toLowerCase()} again`} />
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
  card: { borderWidth: 2, borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card, overflow: 'hidden' },
  photo: { height: 204 },
  label: { position: 'absolute', top: 10, left: 10, right: 10 },
  body: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  words: { gap: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', gap: 12 },
});
