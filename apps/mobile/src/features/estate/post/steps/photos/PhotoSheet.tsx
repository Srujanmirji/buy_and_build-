import { StyleSheet, View } from 'react-native';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Photo } from '@/features/ui/Photo';
import { Sheet } from '@/features/ui/Sheet';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError, Note } from '../../fields';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';
import { PHOTO_TAG_NAMES, sourceOf } from './photoSource';

interface PhotoSheetProps {
  isVisible: boolean;
  /** The last photo opened: kept while the sheet slides away. Null before the first. */
  photo: QueuedPhoto | null;
  name: string;
  isCover: boolean;
  /** What a photo of this kind of property can show. */
  tags: readonly ListingPhotoTag[];
  token: string | null;
  onClose: () => void;
  onRetry: () => void;
  onCover: () => void;
  onRemove: () => void;
  onTag: (tag: ListingPhotoTag | null) => void;
}

/** What can be done with one photo or floor plan (PhotoLabel). */
export function PhotoSheet({ isVisible, photo, name, isCover, tags, token, onClose, onRetry, onCover, onRemove, onTag }: PhotoSheetProps) {
  const c = useColors();
  const current = photo?.tag ?? null;
  const upload = photo ? photoTile(photo) : null;
  const picture = photo ? sourceOf(photo, token) : null;
  const isPhoto = photo?.kind === 'photo';
  // A tag the kind no longer offers stays listed and chosen, as on the website.
  const offered = current !== null && !tags.includes(current) ? [current, ...tags] : tags;
  const options = [{ tag: null, label: 'Not sure' }, ...offered.map((tag) => ({ tag, label: PHOTO_TAG_NAMES[tag] }))];

  return (
    <Sheet isVisible={isVisible} title={isPhoto ? `What does ${name.toLowerCase()} show?` : name} onClose={onClose}>
      {picture ? (
        <View style={[styles.preview, { backgroundColor: c.raised }]}>
          <Photo source={picture.source} headers={picture.headers} isPaper={photo?.kind === 'floor_plan'} />
        </View>
      ) : null}
      {upload?.state === 'uploading' ? <Note>{upload.label}</Note> : null}
      <FieldError message={upload?.reason ?? ''} />
      {upload?.canRetry ? <Button label="Try again" variant="dark" icon="refresh" onPress={onRetry} accessibilityHint="Uploads it again" /> : null}
      {isPhoto ? <Note>Buyers can jump straight to the room they want.</Note> : null}
      {isPhoto ? (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="What it shows">
          {options.map((option) => (
            <Chip key={option.label} role="radio" label={option.label} isSelected={option.tag === current} onPress={() => onTag(option.tag)} />
          ))}
        </View>
      ) : null}
      <View style={[styles.actions, { borderTopColor: c.line }]}>
        {isPhoto && !isCover ? (
          <View style={styles.grow}>
            <Button label="Make cover" variant="dark" onPress={onCover} />
          </View>
        ) : null}
        <View style={styles.grow}>
          <Button label={photo?.status === 'uploading' && (photo.progress ?? 0) < 100 ? 'Cancel upload' : 'Remove'} variant="destructive" onPress={onRemove} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  preview: { height: 220, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 12, paddingTop: 16, borderTopWidth: 1 },
  grow: { flex: 1 },
});
