import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { pickPhotos, uploadProgress } from '@buybuild/utils/listing-form/post-photos';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { FieldError, Note } from '../../fields';
import { exportedImage } from '../../pickedImage';
import type { PhotoKind, QueuedPhoto } from '../../photoQueue';
import type { DraftPhotos } from '../../useDraftPhotos';
import { PhotoTile, type TileAction } from './PhotoTile';

interface MediaSectionProps {
  photos: DraftPhotos;
  kind: PhotoKind;
  items: readonly QueuedPhoto[];
  max: number;
  title: string;
  hint: string;
  /** Opens the "what it shows" choices for one photo. */
  onTag: (photo: QueuedPhoto, name: string) => void;
}

const ADD = 'add';
/** The picker hands over a compressed JPEG or PNG copy, whatever the photo was; the limit is on that. */
const LIMITS = 'Any photo on your phone, up to 8 MB each once compressed';

/**
 * Photos, or floor plans: picked from the library (several at once), each sent
 * to the draft as soon as it is picked. After a remove, cover or retry the
 * screen reader lands where the website's keyboard focus does.
 */
export function MediaSection({ photos, kind, items, max, title, hint, onTag }: MediaSectionProps) {
  const c = useColors();
  const [note, setNote] = useState('');
  const controls = useRef(new Map<string, View | null>());
  const [focusOn, setFocusOn] = useState<{ key: string } | null>(null);
  const noun = kind === 'photo' ? 'photos' : 'floor plans';
  const label = kind === 'photo' ? 'Photo' : 'Floor plan';
  const progress = uploadProgress(items);

  useEffect(() => {
    const node = focusOn ? findNodeHandle(controls.current.get(focusOn.key) ?? null) : null;
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [focusOn]);

  // Said as each one lands or fails, not as bytes move, and not on arriving at the step.
  const saidProgress = useRef(progress);
  useEffect(() => {
    if (progress === saidProgress.current) return;
    saidProgress.current = progress;
    if (progress) AccessibilityInfo.announceForAccessibility(progress);
  }, [progress]);

  const pick = async () => {
    setNote('');
    // Until the draft's own photos are read, the room left is not known.
    if (!photos.queue.loaded()) return setNote(photos.hold);
    const room = max - items.length;
    // A limit of 0 would mean "no limit" to the picker.
    if (room <= 0) return setNote(`Up to ${max} ${noun}. Remove one to add another.`);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      quality: 0.8,
      exif: false,
    });
    if (result.canceled) return;
    const files = result.assets.map((asset) => {
      const file = exportedImage(asset, process.env.EXPO_OS);
      return { ...file, type: file.mimeType };
    });
    const { kept, problem } = pickPhotos(files, items.length, max, noun);
    setNote(problem);
    if (problem) AccessibilityInfo.announceForAccessibility(problem);
    void photos.queue.add(kept, kind);
  };

  const act = async (photo: QueuedPhoto, index: number, name: string, action: TileAction) => {
    if (action === 'tag') return onTag(photo, name);
    if (action === 'retry') {
      void photos.queue.retry(photo.id);
      // Retry goes once the photo is waiting again, so focus moves to its Remove.
      return setFocusOn({ key: `${photo.id}:remove` });
    }
    if (action === 'cover') {
      const isCover = await photos.queue.makeCover(photo.id);
      // First now, where it has a Remove but no Make cover.
      return setFocusOn({ key: `${photo.id}:${isCover ? 'remove' : 'cover'}` });
    }
    const neighbour = items[index + 1] ?? items[index - 1];
    const isRemoved = await photos.queue.remove(photo.id);
    setFocusOn({ key: !isRemoved ? `${photo.id}:remove` : neighbour ? `${neighbour.id}:remove` : ADD });
  };

  return (
    <View style={styles.section}>
      <Text style={[textStyles.headline, { color: c.ink }]}>
        {title}
        <Text style={[textStyles.footnote, { color: c.muted }]}> (optional, up to {max})</Text>
      </Text>
      <Note>{hint}</Note>
      <Pressable
        ref={(node) => {
          controls.current.set(ADD, node);
        }}
        onPress={() => void pick()}
        accessibilityRole="button"
        accessibilityLabel={`Add ${noun}`}
        accessibilityHint={LIMITS}
        style={({ pressed }) => [styles.add, { borderColor: c.control, backgroundColor: pressed ? c.actionPale : c.surface }]}
      >
        <Text style={[textStyles.headline, { color: c.ink }]}>{items.length ? `Add more ${noun}` : `Add ${noun}`}</Text>
        <Text style={[textStyles.footnote, { color: c.muted }]}>{LIMITS}</Text>
      </Pressable>
      <FieldError message={note} isLive />
      {items.map((photo, index) => {
        const name = `${label} ${index + 1}`;
        return (
          <PhotoTile
            key={photo.id}
            photo={photo}
            name={name}
            count={items.length}
            isCover={kind === 'photo' && index === 0}
            isBusy={photos.busy.has(photo.id)}
            token={photos.token}
            onAction={(action) => void act(photo, index, name, action)}
            actionRef={(action, node) => {
              controls.current.set(`${photo.id}:${action}`, node);
            }}
          />
        );
      })}
      {progress ? (
        <Text style={[textStyles.footnote, { color: c.muted }]}>{progress}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  add: {
    minHeight: minTouch + 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
});
