import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, StyleSheet, View, findNodeHandle } from 'react-native';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { pickPhotos, uploadProgress } from '@buybuild/utils/listing-form/post-photos';
import { FieldError, Note } from '../../fields';
import { exportedImage } from '../../pickedImage';
import type { PhotoKind, QueuedPhoto } from '../../photoQueue';
import { photoTileRows } from '../../rowValues';
import type { DraftPhotos } from '../../useDraftPhotos';
import { PhotoSheet } from './PhotoSheet';
import { AddTile, PhotoTile, type TileSize } from './PhotoTile';

interface PhotoGridProps {
  photos: DraftPhotos;
  kind: PhotoKind;
  items: readonly QueuedPhoto[];
  max: number;
  /** What a photo can be said to show; none for floor plans. */
  tags?: readonly ListingPhotoTag[];
}

const ADD = 'add';
/** The picker hands over a compressed JPEG or PNG copy, whatever the photo was; the limit is on that. */
const LIMITS = 'Any photo on your phone, up to 8 MB each once compressed';
const SIZES: readonly TileSize[] = ['cover', 'pair', 'third'];
/** The sheet over the photos has to be gone before a screen reader can be sent back to them. */
const SHEET_GONE_MS = 400;

/**
 * Photos, or floor plans: picked from the library (several at once), each sent
 * to the draft as soon as it is picked. After a remove, cover or retry the
 * screen reader lands where the website's keyboard focus does.
 */
export function PhotoGrid({ photos, kind, items, max, tags = [] }: PhotoGridProps) {
  const [note, setNote] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const tiles = useRef(new Map<string, View | null>());
  const [focusOn, setFocusOn] = useState<{ key: string } | null>(null);
  const noun = kind === 'photo' ? 'photos' : 'floor plans';
  const progress = uploadProgress(items);
  const openAt = items.findIndex((photo) => photo.id === openId);
  const open = items[openAt] ?? null;
  // The sheet still shows its photo while it slides away.
  const [shown, setShown] = useState<{ photo: QueuedPhoto; index: number } | null>(null);
  if (open && (shown?.photo !== open || shown.index !== openAt)) setShown({ photo: open, index: openAt });
  const nameAt = (index: number) => `${kind === 'photo' ? 'Photo' : 'Floor plan'} ${index + 1}`;
  const close = () => setOpenId(null);

  useEffect(() => {
    if (!focusOn) return;
    const timer = setTimeout(() => {
      const node = findNodeHandle(tiles.current.get(focusOn.key) ?? null);
      if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
    }, SHEET_GONE_MS);
    return () => clearTimeout(timer);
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

  const retry = (photo: QueuedPhoto) => {
    close();
    void photos.queue.retry(photo.id);
    setFocusOn({ key: photo.id });
  };
  const makeCover = async (photo: QueuedPhoto) => {
    close();
    await photos.queue.makeCover(photo.id);
    setFocusOn({ key: photo.id });
  };
  const remove = async (photo: QueuedPhoto, index: number) => {
    close();
    const neighbour = items[index + 1] ?? items[index - 1];
    const isRemoved = await photos.queue.remove(photo.id);
    setFocusOn({ key: isRemoved ? (neighbour?.id ?? ADD) : photo.id });
  };

  return (
    <View>
      <View style={styles.rows}>
        {photoTileRows(items.length + 1).map((slots, row) => {
          const size = SIZES[Math.min(row, SIZES.length - 1)] ?? 'third';
          return (
            <View key={slots[0]} style={[styles.row, size === 'third' && styles.thirds]}>
              {Array.from({ length: Math.min(row + 1, 3) }, (_, column) => {
                const index = slots[column];
                const photo = index === undefined ? undefined : items[index];
                return (
                  <View key={photo?.id ?? `${column}-empty`} style={styles.slot}>
                    {photo && index !== undefined ? (
                      <PhotoTile
                        ref={(node) => {
                          tiles.current.set(photo.id, node);
                        }}
                        photo={photo}
                        name={nameAt(index)}
                        count={items.length}
                        size={size}
                        isCover={kind === 'photo' && index === 0}
                        isBusy={photos.busy.has(photo.id)}
                        token={photos.token}
                        onPress={() => setOpenId(photo.id)}
                      />
                    ) : index === undefined ? null : (
                      <AddTile
                        ref={(node) => {
                          tiles.current.set(ADD, node);
                        }}
                        size={size}
                        label={items.length ? `Add more ${noun}` : `Add ${noun}`}
                        hint={LIMITS}
                        onPress={() => void pick()}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
      {progress || note ? (
        <View style={styles.notes}>
          {progress ? <Note>{progress}</Note> : null}
          <FieldError message={note} isLive />
        </View>
      ) : null}
      <PhotoSheet
        isVisible={open !== null}
        photo={shown?.photo ?? null}
        name={nameAt(shown?.index ?? 0)}
        isCover={kind === 'photo' && shown?.index === 0}
        tags={tags}
        onClose={close}
        onRetry={() => open && retry(open)}
        onCover={() => open && void makeCover(open)}
        onRemove={() => open && void remove(open, openAt)}
        onTag={(tag) => {
          if (open) void photos.queue.setTag(open.id, tag);
          close();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 16 },
  row: { flexDirection: 'row', gap: 8 },
  thirds: { gap: 9 },
  slot: { flex: 1 },
  notes: { marginTop: 12, gap: 4 },
});
