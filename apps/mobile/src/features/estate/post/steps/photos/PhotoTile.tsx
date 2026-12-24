import { useContext, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { PHOTO_STATUS_TEXT } from '@buybuild/utils/listing-form/post-photos';
import { Icon } from '@/features/ui/Icon';
import { InsideSheet } from '@/features/ui/insideSheet';
import { Photo } from '@/features/ui/Photo';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import type { QueuedPhoto } from '../../photoQueue';
import { sourceOf } from './photoSource';

/** Width over height, from the design: the cover, one of a pair, one of three. */
export type TileSize = 'cover' | 'pair' | 'third';

interface PhotoTileProps {
  photo: QueuedPhoto;
  /** "Photo 3" or "Floor plan 2": said until it is known what the photo shows. */
  name: string;
  count: number;
  size: TileSize;
  isCover: boolean;
  isBusy: boolean;
  token: string | null;
  onPress: () => void;
  /** Kept by the grid, so a screen reader can land here after the photos change. */
  ref: Ref<View>;
}

/** One photo or floor plan, with what it shows or where its upload is under it. Tapping it opens what can be done. */
export function PhotoTile({ photo, name, count, size, isCover, isBusy, token, onPress, ref }: PhotoTileProps) {
  const c = useColors();
  const { source, headers } = sourceOf(photo, token);
  const tag = photo.tag ? PHOTO_TAG_LABELS[photo.tag] : '';
  const status = photo.status === 'uploaded' ? '' : PHOTO_STATUS_TEXT[photo.status];
  const caption = [isCover ? 'Cover' : '', status || tag || (isCover ? '' : name)].filter(Boolean).join(' · ');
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
      style={({ pressed }) => [styles.tile, (pressed || isBusy) && styles.pressed]}
    >
      <View style={[styles.frame, styles[size]]}>
        <Photo source={source} headers={headers} />
        {size === 'cover' ? (
          <View style={[styles.more, { backgroundColor: c.overPhoto }]}>
            <Icon name="more" size={24} color={c.ink} />
          </View>
        ) : null}
      </View>
      <Text style={[textStyles.caption, { color: photo.status === 'failed' ? c.danger : c.muted }]}>{caption}</Text>
    </Pressable>
  );
}

interface AddTileProps {
  size: TileSize;
  /** "Add photos": the tile itself says only "Add". */
  label: string;
  hint: string;
  onPress: () => void;
  ref: Ref<View>;
}

/** The last tile: opens the phone's photos. */
export function AddTile({ size, label, hint, onPress, ref }: AddTileProps) {
  const c = useColors();
  const isInSheet = useContext(InsideSheet);
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => [styles.frame, styles[size], styles.add, { backgroundColor: isInSheet ? c.raised : c.surface }, pressed && styles.pressed]}
    >
      <Icon name="plus" size={28} color={c.ink} />
      <Text style={[textStyles.label, { color: c.ink }]}>Add</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { gap: 8 },
  frame: { overflow: 'hidden', borderCurve: 'continuous' },
  cover: { aspectRatio: 372 / 320, borderRadius: radius.card },
  pair: { aspectRatio: 182 / 196, borderRadius: radius.control },
  third: { aspectRatio: 118 / 148, borderRadius: radius.control },
  add: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  more: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: minTouch,
    height: minTouch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
