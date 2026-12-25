import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, StyleSheet, View, findNodeHandle, type StyleProp, type ViewStyle } from 'react-native';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { launchPicker, PhotoSourceSheet } from '@/features/ui/PhotoSourceSheet';
import { pickPhotos, uploadProgress } from '@buybuild/utils/listing-form/post-photos';
import { radius } from '@/lib/theme';
import { pickFailedWords, type PhotoFrom } from '@/lib/photoFrom';
import { useColors } from '@/lib/useColors';
import { FieldError, Note } from '../../fields';
import { exportedImage } from '../../pickedImage';
import { PHOTO_LOADING_HOLD, type PhotoKind, type QueuedPhoto } from '../../photoQueue';
import type { DraftPhotos } from '../../useDraftPhotos';
import { FailedPhoto } from './FailedPhoto';
import { mosaicRows, type MosaicRow } from './mosaic';
import { PhotoSheet } from './PhotoSheet';
import { AddTile, PhotoTile } from './PhotoTile';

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
/** The sheet over the photos has to be gone before a screen reader can be sent back to them. */
const SHEET_GONE_MS = 400;

/**
 * Photos, or floor plans: taken with the camera, or picked from the library (several at once), each sent
 * to the draft as soon as it is picked. After a remove, cover or retry the
 * screen reader lands where the website's keyboard focus does.
 *
 * Photos sit as PostPhotos draws them. While one has failed it comes first,
 * large (PostErrors), and the rest close up into threes, as floor plans always do.
 */
export function PhotoGrid({ photos, kind, items, max, tags = [] }: PhotoGridProps) {
  const c = useColors();
  const [note, setNote] = useState('');
  const [isPreparing, setPreparing] = useState(false);
  const [isChoosing, setChoosing] = useState(false);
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

  const add = () => {
    setNote('');
    // Until the draft's own photos are read, the room left is not known.
    if (!photos.queue.loaded()) return setNote(photos.hold);
    const room = max - items.length;
    // A limit of 0 would mean "no limit" to the picker.
    if (room <= 0) return setNote(`Up to ${max} ${noun}. Remove one to add another.`);
    setChoosing(true);
  };

  const pick = async (from: PhotoFrom) => {
    setPreparing(true);
    try {
      const result = await launchPicker(from, {
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: max - items.length,
        // iPhone photos are HEIC, which the API does not take: ask iOS for a JPEG instead.
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        // Meant to keep a detailed 48 MP photo under the 8 MB limit.
        quality: 0.5,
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
    } catch {
      setNote(pickFailedWords(from));
      AccessibilityInfo.announceForAccessibility(pickFailedWords(from));
    } finally {
      setPreparing(false);
    }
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

  const failed = items.filter((photo) => photo.status === 'failed');
  const rest = items.filter((photo) => photo.status !== 'failed');
  const isMosaic = kind === 'photo' && failed.length === 0;
  const keep = (key: string) => (node: View | null) => {
    tiles.current.set(key, node);
  };
  // A place past the last photo is the Add tile's.
  const tile = (list: readonly QueuedPhoto[], slot: number, style: StyleProp<ViewStyle>) => {
    const photo = list[slot];
    if (!photo) {
      return <AddTile key={ADD} ref={keep(ADD)} style={style} label={items.length ? `Add more ${noun}` : `Add ${noun}`} hint={LIMITS} isPreparing={isPreparing} onPress={add} />;
    }
    const index = items.indexOf(photo);
    return (
      <PhotoTile
        key={photo.id}
        ref={keep(photo.id)}
        style={style}
        photo={photo}
        name={nameAt(index)}
        count={items.length}
        isCover={kind === 'photo' && index === 0}
        isLarge={isMosaic && index === 0}
        isBusy={photos.busy.has(photo.id)}
        token={photos.token}
        onPress={() => setOpenId(photo.id)}
      />
    );
  };
  const mosaicRow = ({ kind: shape, slots }: MosaicRow) => {
    const [first = 0, second = 0, third = 0] = slots;
    if (shape === 'cover') return <View key={first}>{tile(items, first, styles.coverTile)}</View>;
    if (shape === 'trio') {
      return (
        <View key={first} style={styles.row}>
          <View style={styles.wider}>{tile(items, first, styles.tall)}</View>
          <View style={styles.stack}>
            {tile(items, second, styles.short)}
            {tile(items, third, styles.short)}
          </View>
        </View>
      );
    }
    return (
      <View key={first} style={styles.row}>
        <View style={styles.narrow}>{tile(items, first, styles.wide)}</View>
        {shape === 'pair' ? <View style={styles.wider}>{tile(items, second, styles.wide)}</View> : null}
      </View>
    );
  };
  // In threes: what did not fail, then the Add tile.
  const thirds = Array.from({ length: Math.ceil((rest.length + 1) / 3) }, (_, row) => row * 3);

  if (kind === 'photo' && photos.hold === PHOTO_LOADING_HOLD) {
    return <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading photos" style={[styles.coverTile, styles.loading, { backgroundColor: c.raised }]} />;
  }

  return (
    <View>
      <View style={styles.rows}>
        {failed.map((photo) => {
          const index = items.indexOf(photo);
          return (
            <FailedPhoto
              key={photo.id}
              ref={keep(photo.id)}
              photo={photo}
              name={nameAt(index)}
              isBusy={photos.busy.has(photo.id)}
              token={photos.token}
              onRetry={() => retry(photo)}
              onRemove={() => void remove(photo, index)}
            />
          );
        })}
        {isMosaic
          ? mosaicRows(items.length + 1).map(mosaicRow)
          : thirds.map((start) => (
              <View key={start} style={styles.threes}>
                {[start, start + 1, start + 2].map((slot) => (
                  <View key={slot} style={styles.narrow}>
                    {slot <= rest.length ? tile(rest, slot, styles.third) : null}
                  </View>
                ))}
              </View>
            ))}
      </View>
      {progress || note ? (
        <View style={styles.notes}>
          {progress ? <Note>{progress}</Note> : null}
          <FieldError message={note} isLive />
        </View>
      ) : null}
      <PhotoSourceSheet
        isVisible={isChoosing}
        title={`Add ${noun}`}
        note={`Up to ${max} ${noun}, up to 8 MB each once compressed.`}
        onPick={pick}
        onClose={() => setChoosing(false)}
      />
      <PhotoSheet
        isVisible={open !== null}
        photo={shown?.photo ?? null}
        name={nameAt(shown?.index ?? 0)}
        isCover={kind === 'photo' && shown?.index === 0}
        tags={tags}
        token={photos.token}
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
  rows: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  threes: { flexDirection: 'row', gap: 8 },
  stack: { flex: 1, gap: 10 },
  narrow: { flex: 1 },
  wider: { flex: 1.3 },
  // The drawn heights: the words on a photo lie over it, so they do not push against these.
  coverTile: { height: 300 },
  tall: { height: 262 },
  short: { height: 126 },
  wide: { height: 132 },
  third: { height: 116 },
  loading: { borderRadius: radius.card },
  notes: { marginTop: 12, gap: 4 },
});
