import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { Sheet } from '@/features/ui/Sheet';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError } from '../../fields';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';
import { sourceOf } from './photoSource';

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
  const options = [{ tag: null, label: 'Not sure' }, ...offered.map((tag) => ({ tag, label: PHOTO_TAG_LABELS[tag] }))];

  return (
    <Sheet isVisible={isVisible} title={isPhoto ? `${name}: what it shows` : name} onClose={onClose}>
      {picture ? (
        <View style={[styles.preview, { backgroundColor: c.raised }]}>
          <Photo source={picture.source} headers={picture.headers} />
        </View>
      ) : null}
      <FieldError message={upload?.reason ?? ''} />
      {upload?.canRetry ? <Button label="Try again" variant="secondary" icon="refresh" onPress={onRetry} accessibilityHint="Uploads it again" /> : null}
      {isPhoto ? (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="What it shows">
          {options.map((option) => {
            const isOn = option.tag === current;
            const ink = isOn ? c.onInk : c.ink;
            return (
              <Pressable
                key={option.label}
                onPress={() => onTag(option.tag)}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: isOn, checked: isOn }}
                style={[styles.chip, { backgroundColor: isOn ? c.ink : c.page, borderColor: isOn ? c.ink : c.controlLine }]}
              >
                <Text style={[textStyles.labelSmall, { color: ink }]}>{option.label}</Text>
                {isOn ? <Icon name="check" size={18} color={ink} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={[styles.actions, { borderTopColor: c.line }]}>
        {isPhoto && !isCover ? (
          <View style={styles.grow}>
            <Button label="Make cover" variant="quiet" onPress={onCover} />
          </View>
        ) : null}
        <View style={styles.grow}>
          <Button label="Remove" variant="destructive" onPress={onRemove} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  preview: { height: 232, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexGrow: 1,
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  actions: { flexDirection: 'row', gap: 12, paddingTop: 16, borderTopWidth: 1 },
  grow: { flex: 1 },
});
