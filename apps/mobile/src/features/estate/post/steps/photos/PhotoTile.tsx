import type { Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { minTouch, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';
import { sourceOf } from './photoSource';

interface PhotoTileProps {
  photo: QueuedPhoto;
  /** "Photo 3" or "Floor plan 2": said until it is known what the photo shows. */
  name: string;
  count: number;
  isCover: boolean;
  /** The cover in its own wide place, with its button. Among the failed photos it is one of three. */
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
  const tag = photo.tag ? PHOTO_TAG_LABELS[photo.tag] : '';
  const upload = photoTile(photo);
  const status = upload.state === 'done' ? '' : upload.label;
  const shows = status || tag || (isCover ? '' : name);
  // One of three has room for one word about the cover: that it is the cover, unless its upload says otherwise.
  const about = isLarge || status ? shows.toLowerCase() : '';
  // The cover's own place says "Cover" in bold, then what it shows; a small tile says it like any other word.
  const isLead = isCover && isLarge;
  const rest = about ? `, ${about}` : '';
  const caption = isLead ? rest : isCover ? `Cover${rest}` : shows;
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
      style={({ pressed }) => [styles.tile, isLarge && styles.cover, style, { backgroundColor: c.raised }, (pressed || isBusy) && styles.pressed]}
    >
      <View style={[StyleSheet.absoluteFill, styles.clip]}>
        <Photo source={source} headers={headers} />
      </View>
      {isLarge ? (
        <View style={[styles.more, { backgroundColor: c.overPhoto }]}>
          <Icon name="more" size={24} color={c.ink} />
        </View>
      ) : null}
      <View style={[styles.label, isLarge && styles.coverLabel]}>
        <PhotoLabel label={caption} lead={isLead ? 'Cover' : undefined} />
      </View>
    </Pressable>
  );
}

interface AddTileProps {
  /** "Add photos": the tile itself says only "Add". */
  label: string;
  hint: string;
  /** The phone is still handing over what was picked. */
  isPreparing: boolean;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  ref: Ref<View>;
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
      style={({ pressed }) => [styles.tile, styles.add, style, { backgroundColor: c.properties }, pressed && styles.pressed]}
    >
      {isPreparing ? <ActivityIndicator color={c.ink} /> : <Icon name="plus" size={30} color={c.ink} />}
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>{isPreparing ? 'Preparing…' : 'Add'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.card, borderCurve: 'continuous' },
  cover: { boxShadow: shadows.card },
  // The picture is clipped here, not on the tile: clipping there would cut the cover's shadow too.
  clip: { overflow: 'hidden', borderRadius: radius.card, borderCurve: 'continuous' },
  add: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  more: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: minTouch,
    height: minTouch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  coverLabel: { left: 10, right: 10, bottom: 10 },
  pressed: { opacity: 0.75 },
});
