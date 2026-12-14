import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { PHOTO_STATUS_TEXT } from '@buybuild/utils/listing-form/post-photos';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import type { QueuedPhoto } from '../../photoQueue';

export type TileAction = 'cover' | 'remove' | 'retry' | 'tag';

interface PhotoTileProps {
  photo: QueuedPhoto;
  /** "Photo 3" or "Floor plan 2": how it is named in every label. */
  name: string;
  count: number;
  isCover: boolean;
  isBusy: boolean;
  token: string | null;
  onAction: (action: TileAction) => void;
  /** Kept by the step, so focus can land on a control after it changes the list. */
  actionRef: (action: TileAction, node: View | null) => void;
}

/** A picked photo shows from the phone; a server copy needs the session, as a draft is private. */
export function sourceOf(photo: QueuedPhoto, token: string | null) {
  if (photo.uri) return { uri: photo.uri };
  const uri = imageUri(photo.url, API_BASE_URL) ?? '';
  // The session goes only to the API itself, never to another host a URL might name.
  const isApi = uri.startsWith(API_BASE_URL.endsWith('/') ? API_BASE_URL : `${API_BASE_URL}/`);
  return { uri, headers: token && isApi ? { Authorization: `Bearer ${token}` } : undefined };
}

/** One photo or floor plan: its picture, where its upload is, and what can be done with it. */
export function PhotoTile({ photo, name, count, isCover, isBusy, token, onAction, actionRef }: PhotoTileProps) {
  const c = useColors();
  const status = PHOTO_STATUS_TEXT[photo.status];
  const tag = photo.tag ? PHOTO_TAG_LABELS[photo.tag] : '';
  const summary = [`${name} of ${count}`, isCover ? 'cover' : '', tag, status.replace('…', '').toLowerCase()].filter(Boolean).join(', ');
  const isFailed = photo.status === 'failed';

  const action = (kind: TileAction, label: string, words: string, isDestructive = false) => (
    <Pressable
      key={kind}
      ref={(node) => actionRef(kind, node)}
      onPress={() => onAction(kind)}
      disabled={isBusy}
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${words}`}
      accessibilityState={{ disabled: isBusy }}
      style={({ pressed }) => [styles.action, { borderColor: c.border }, pressed && { backgroundColor: c.surfaceDim }, isBusy && styles.inert]}
    >
      <Text style={[textStyles.subheadline, { color: isDestructive ? c.error : c.actionText }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.tile, { borderColor: isFailed ? c.error : c.border }]}>
      {/* The picture and its state are read as one line; the buttons after it are each named. */}
      <View style={styles.top} accessible accessibilityLabel={summary}>
        <Image source={sourceOf(photo, token)} style={[styles.thumb, { backgroundColor: c.surfaceDim }]} accessibilityIgnoresInvertColors />
        <View style={styles.text}>
          <Text style={[textStyles.headline, { color: c.ink }]}>
            {name}
            {isCover ? <Text style={{ color: c.actionText }}> · Cover</Text> : null}
          </Text>
          {tag ? <Text style={[textStyles.footnote, { color: c.muted }]}>{tag}</Text> : null}
          <Text style={[textStyles.footnote, { color: isFailed ? c.error : c.muted }]}>{status}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        {isFailed ? action('retry', 'Retry', 'retry') : null}
        {photo.kind === 'photo' ? action('tag', tag ? 'Change what it shows' : 'What it shows', 'choose what it shows') : null}
        {photo.kind === 'photo' && !isCover ? action('cover', 'Make cover', 'make cover') : null}
        {action('remove', 'Remove', 'remove', true)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', padding: 10, gap: 8 },
  top: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 88, height: 88, borderRadius: radius.control },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    minHeight: minTouch,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.control,
  },
  inert: { opacity: 0.45 },
});
