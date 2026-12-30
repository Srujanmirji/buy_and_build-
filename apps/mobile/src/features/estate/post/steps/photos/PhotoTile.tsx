import type { Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Badge } from '@/features/ui/Badge';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';
import { PHOTO_TAG_NAMES, sourceOf } from './photoSource';

interface PhotoTileProps {
  photo: QueuedPhoto;
  /** "Photo 3" or "Floor plan 2": said until it is known what the photo shows. */
  name: string;
  count: number;
  isCover: boolean;
  /** The cover in its own wide place. Among the failed photos it is one of three. */
  isLarge: boolean;
  isBusy: boolean;
  token: string | null;
  onPress: () => void;
  /** Its height, from the row it sits in. */
  style: StyleProp<ViewStyle>;
  /** Kept by the grid, so a screen reader can land here after the photos change. */
  ref: Ref<View>;
}

/** One photo or floor plan, with what it shows or where its upload is on it. Tapping it opens what can be done. */
export function PhotoTile({ photo, name, count, isCover, isLarge, isBusy, token, onPress, style, ref }: PhotoTileProps) {
  const c = useColors();
  const { source, headers } = sourceOf(photo, token);
  const tag = photo.tag ? PHOTO_TAG_NAMES[photo.tag] : '';
  const upload = photoTile(photo);
  const status = upload.state === 'done' ? '' : upload.label;
  // A small cover has room for one word: that it is the cover, unless its upload says otherwise.
  const shows = status || (isCover && !isLarge ? 'Cover' : tag || (isCover ? '' : name));
  const what = isCover ? 'Cover photo' : tag ? `${tag} photo` : name;
  const choices = photo.kind === 'photo' && !isCover ? 'Change, make cover or remove' : photo.kind === 'photo' ? 'Change or remove' : 'Remove';

  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={isBusy}
      accessibilityRole="button"
      accessibilityLabel={`${[what, status.replace('…', '')].filter(Boolean).join(', ')}. ${choices}`}
      accessibilityHint={`${name} of ${count}`}
      accessibilityState={{ disabled: isBusy, busy: isBusy }}
      style={({ pressed }) => [styles.tile, style, { backgroundColor: c.raised }, (pressed || isBusy) && styles.pressed]}
    >
      <View style={[StyleSheet.absoluteFill, styles.clip]}>
        <Photo source={source} headers={headers} isPaper={photo.kind === 'floor_plan'} />
      </View>
      {isLarge ? (
        <View style={styles.coverMark}>
          <Badge label="Cover" />
        </View>
      ) : null}
      {shows ? (
        <View style={styles.label}>
          <PhotoLabel label={shows} />
        </View>
      ) : null}
    </Pressable>
  );
}

interface AddTileProps {
  /** "Add more photos" once there are some. */
  label: string;
  hint: string;
  /** The phone is still handing over what was picked. */
  isPreparing: boolean;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  ref: Ref<View>;
}

/** Stands for the photos past the second row, and shows them. */
export function MoreTile({ count, onPress, style }: { count: number; onPress: () => void; style: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${count} more photos. See all`}
      style={({ pressed }) => [styles.tile, styles.add, style, { backgroundColor: c.tint }, pressed && styles.pressed]}
    >
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>{count} more</Text>
      <Text style={[textStyles.caption, { color: c.ink }]}>See all</Text>
    </Pressable>
  );
}

/** The last tile: opens the phone's photos. */
export function AddTile({ label, hint, isPreparing, onPress, style, ref }: AddTileProps) {
  const c = useColors();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={isPreparing}
      accessibilityRole="button"
      accessibilityLabel={isPreparing ? 'Preparing' : label}
      accessibilityHint={isPreparing ? undefined : hint}
      accessibilityState={{ disabled: isPreparing, busy: isPreparing }}
      style={({ pressed }) => [styles.tile, styles.add, styles.dashed, style, { backgroundColor: c.page, borderColor: c.controlLine }, pressed && styles.pressed]}
    >
      {isPreparing ? <ActivityIndicator color={c.ink} /> : <Icon name="plus" size={22} color={c.ink} />}
      <Text style={[textStyles.captionStrong, { color: c.ink }]}>{isPreparing ? 'Preparing…' : 'Add photos'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.control, borderCurve: 'continuous' },
  clip: { overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4 },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed' },
  coverMark: { position: 'absolute', top: 10, left: 10 },
  label: { position: 'absolute', left: 6, right: 6, bottom: 6 },
  pressed: { opacity: 0.75 },
});
