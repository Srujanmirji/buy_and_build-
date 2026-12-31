import { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { AccessibilityInfo, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { launchPicker, PhotoSourceSheet } from '@/features/ui/PhotoSourceSheet';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pickPhotos, uploadProgress } from '@buybuild/utils/listing-form/post-photos';
import { radius, textStyles } from '@/lib/theme';
import { leftOutWords, pickFailedWords, type PhotoFrom } from '@/lib/photoFrom';
import { useColors } from '@/lib/useColors';
import { FieldError, Note } from '../../fields';
import { exportedImage } from '../../pickedImage';
import { PHOTO_LOADING_HOLD, standingNote, type PhotoKind, type QueuedPhoto } from '../../photoQueue';
import { canRetryPhoto, removalQuestion, tryAgainWords } from '../../photoTile';
import type { DraftPhotos } from '../../useDraftPhotos';
import { FailedPhoto } from './FailedPhoto';
import { PhotoSheet } from './PhotoSheet';
import { AddTile, MoreTile, PhotoTile } from './PhotoTile';

interface PhotoGridProps {
  photos: DraftPhotos;
  kind: PhotoKind;
  items: readonly QueuedPhoto[];
  max: number;
  /** What a photo can be said to show; none for floor plans. */
  tags?: readonly ListingPhotoTag[];
}

const ADD = 'add';
/** Small photos shown before "See all"; Add takes the sixth place. */
const SMALL_PLACES = 5;
/** The picker hands over a compressed JPEG or PNG copy, whatever the photo was; the limit is on that. */
const LIMITS = 'Any photo on your phone, up to 8 MB each once compressed';
/** The sheet over the photos has to be gone before a screen reader can be sent back to them. */
const SHEET_GONE_MS = 400;

/**
 * Photos, or floor plans: taken with the camera, or picked from the library (several at once), each sent
 * to the draft as soon as it is picked. After a remove, cover or retry the
 * screen reader lands where the website's keyboard focus does.
 *
 * Photos sit as PostPhotos draws them: the cover large, the rest in threes.
 * While one has failed it comes first, large (PostErrors). Floor plans are in twos.
 */
export function PhotoGrid({ photos, kind, items, max, tags = [] }: PhotoGridProps) {
  const c = useColors();
  const [said, setNote] = useState('');
  const note = standingNote(said, photos.queue.loaded());
  const [isPreparing, setPreparing] = useState(false);
  const [isChoosing, setChoosing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const tiles = useRef(new Map<string, View | null>());
  const [focusOn, setFocusOn] = useState<{ key: string } | null>(null);
  const [isAll, setAll] = useState(false);
  const isPhotos = kind === 'photo';
  const noun = kind === 'photo' ? 'photos' : 'floor plans';
  const progress = tryAgainWords(uploadProgress(items, canRetryPhoto));
  const isSending = items.some((photo) => photo.status !== 'uploaded');
  const openAt = items.findIndex((photo) => photo.id === openId);
  const open = items[openAt] ?? null;
  // Asked about before it is deleted; the words stay while the question fades out.
  const [asking, setAsking] = useState<{ photo: QueuedPhoto; index: number } | null>(null);
  const [isAsking, setAskingOpen] = useState(false);
  const question = asking ? removalQuestion(asking.photo) : null;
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
        const file = exportedImage(asset);
        return { ...file, type: file.mimeType };
      });
      const { kept, problem } = pickPhotos(files, items.length, max, noun);
      const words = [leftOutWords(from, result.leftOut, kept.length), problem].filter(Boolean).join(' ');
      setNote(words);
      if (words) AccessibilityInfo.announceForAccessibility(words);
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
    // There may be room again.
    setNote('');
    const neighbour = items[index + 1] ?? items[index - 1];
    const isRemoved = await photos.queue.remove(photo.id);
    setFocusOn({ key: isRemoved ? (neighbour?.id ?? ADD) : photo.id });
  };

  const askOrRemove = (photo: QueuedPhoto, index: number) => {
    if (!removalQuestion(photo)) return void remove(photo, index);
    setAsking({ photo, index });
    setAskingOpen(true);
  };

  const failed = items.filter((photo) => photo.status === 'failed');
  const rest = items.filter((photo) => photo.status !== 'failed');
  // While one has failed the cover is one of the small ones: the failed one is the large one then.
  const isCoverLarge = isPhotos && failed.length === 0 && rest.length > 0;
  const small = isCoverLarge ? rest.slice(1) : rest;
  // Two rows of three: the last place is Add's, and the one before it says how many more there are.
  const isCut = isPhotos && !isAll && small.length > SMALL_PLACES;
  const seen = isCut ? small.slice(0, SMALL_PLACES - 1) : small;
  const shownTiles = isCoverLarge ? [...rest.slice(0, 1), ...seen] : seen;

  if (kind === 'photo' && photos.hold === PHOTO_LOADING_HOLD) {
    return <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading photos" style={[styles.cover, styles.loading, { backgroundColor: c.raised }]} />;
  }

  return (
    <View style={styles.rows}>
      {isPhotos ? null : (
        <View style={styles.head}>
          <View style={styles.grow}>
            <SectionTitle title="Floor plans" variant="heading" />
            <Note>{items.length > 0 ? `${items.length} of ${max} added` : 'A drawing or photo of the layout'}</Note>
          </View>
          <View ref={(node) => void tiles.current.set(ADD, node)} collapsable={false}>
            <Button label="Add plan" accessibilityLabel="Add floor plans" accessibilityHint={LIMITS} size="small" variant="soft" onPress={add} isLoading={isPreparing} />
          </View>
        </View>
      )}
      {failed.map((photo) => {
        const index = items.indexOf(photo);
        return (
          <FailedPhoto
            key={photo.id}
            ref={(node) => void tiles.current.set(photo.id, node)}
            photo={photo}
            name={nameAt(index)}
            isBusy={photos.busy.has(photo.id)}
            token={photos.token}
            onRetry={() => retry(photo)}
            onRemove={() => void remove(photo, index)}
          />
        );
      })}
      {isPhotos && failed.length > 0 && rest.length > 0 ? (
        <View style={styles.up}>
          <SectionTitle title="Photos that are up" />
        </View>
      ) : null}
      {shownTiles.length > 0 || isPhotos ? (
        <View style={styles.grid}>
          {shownTiles.map((photo) => {
            const index = items.indexOf(photo);
            const isLarge = isCoverLarge && index === 0;
            return (
              <PhotoTile
                key={photo.id}
                ref={(node) => void tiles.current.set(photo.id, node)}
                style={isLarge ? styles.cover : isPhotos ? styles.third : styles.half}
                photo={photo}
                name={nameAt(index)}
                count={items.length}
                isCover={isPhotos && index === 0}
                isLarge={isLarge}
                isBusy={photos.busy.has(photo.id)}
                token={photos.token}
                onPress={() => setOpenId(photo.id)}
              />
            );
          })}
          {isCut ? <MoreTile count={small.length - seen.length} style={styles.third} onPress={() => setAll(true)} /> : null}
          {isPhotos ? (
            <AddTile ref={(node) => void tiles.current.set(ADD, node)} style={items.length > 0 ? styles.third : styles.cover} label={items.length > 0 ? 'Add more photos' : 'Add photos'} hint={LIMITS} isPreparing={isPreparing} onPress={add} />
          ) : null}
        </View>
      ) : null}
      {isPhotos && items.length > 0 ? (
        <View style={styles.counted}>
          <Text style={[textStyles.captionStrong, { color: c.ink }]}>{`${items.length} of ${max} photos`}</Text>
          <Note>Held upright or sideways, both work</Note>
        </View>
      ) : null}
      {isSending || note ? (
        <View>
          {isSending ? <Note>{progress}</Note> : null}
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
        onRemove={() => open && askOrRemove(open, openAt)}
        onTag={(tag) => {
          if (open) void photos.queue.setTag(open.id, tag);
          close();
        }}
      />
      <ConfirmSheet
        isVisible={isAsking}
        title={question?.title ?? ''}
        message={question?.message ?? ''}
        confirmLabel="Remove"
        isDestructive
        onConfirm={() => {
          setAskingOpen(false);
          if (asking) void remove(asking.photo, asking.index);
        }}
        onClose={() => setAskingOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  up: { marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  counted: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  cover: { width: '100%', height: 210 },
  // Three, or two, to a row with the 8 between them, on any width.
  third: { flexBasis: '30%', flexGrow: 1, maxWidth: '32%', height: 92 },
  half: { flexBasis: '45%', flexGrow: 1, maxWidth: '49%', height: 96 },
  loading: { borderRadius: radius.card },
});
