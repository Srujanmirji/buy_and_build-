import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { radius } from '@/lib/theme';
import { galleryLayout, type GalleryTile } from './photoRows';

export interface PhotoMosaicProps {
  photos: readonly string[];
  /** What each photo shows, in the same order: "Living room". Null or missing draws no plate. */
  labels?: readonly (string | null | undefined)[];
  /** Called with the photo's place in `photos`, from 0. */
  onOpen: (index: number) => void;
  /** How many of the home's photos come before these, so "Photo 2 of 5" counts them. `onOpen` still counts from 0. */
  before?: number;
  /** `preview`: the first three (Property). `gallery`: every photo, one large then two columns (Photos). */
  layout?: 'preview' | 'gallery';
  /** `preview` only. The large photo's side: right on a home that is sold or let. */
  lead?: 'left' | 'right';
  /** What each one is, read out as "Photo 2 of 8. Opens full screen". */
  noun?: 'Photo' | 'Floor plan';
}

/** Rounded photos in a mosaic. The parent gives the side margins. Draws nothing without photos. */
export function PhotoMosaic({ photos, labels, onOpen, before = 0, layout = 'preview', lead = 'left', noun = 'Photo' }: PhotoMosaicProps) {
  const tile = (index: number) => (
    <Pressable
      key={index}
      onPress={() => onOpen(index)}
      accessibilityRole="button"
      accessibilityLabel={[labels?.[index], `${noun} ${before + index + 1} of ${before + photos.length}. Opens full screen`].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Photo source={photos[index] ?? null} />
      {labels?.[index] ? (
        <View style={styles.label}>
          <PhotoLabel label={labels[index]} />
        </View>
      ) : null}
    </Pressable>
  );
  // Each column is shaped by its own drawn width, so both end at the same line.
  const sized = ({ index, height }: GalleryTile, width: number) => (
    <View key={index} style={{ aspectRatio: width / height }}>
      {tile(index)}
    </View>
  );
  if (photos.length === 0) return null;

  if (layout === 'preview') {
    return (
      <View style={[styles.row, styles.preview, lead === 'right' && styles.mirrored]}>
        <View style={styles.lead}>{tile(0)}</View>
        {photos.length > 1 ? (
          <View style={styles.stack}>
            {tile(1)}
            {photos.length > 2 ? tile(2) : null}
          </View>
        ) : null}
      </View>
    );
  }

  const { wide, columns } = galleryLayout(photos.length);
  return (
    <View style={styles.gallery}>
      {wide.map((placed) => sized(placed, 372))}
      {columns[0].length > 0 ? (
        <View style={styles.columns}>
          <View style={styles.leftColumn}>{columns[0].map((placed) => sized(placed, 190))}</View>
          <View style={styles.rightColumn}>{columns[1].map((placed) => sized(placed, 170))}</View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  preview: { aspectRatio: 372 / 274 },
  mirrored: { flexDirection: 'row-reverse' },
  lead: { flex: 1.3 },
  stack: { flex: 1, gap: 10 },
  gallery: { gap: 12 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  leftColumn: { flex: 1.12, gap: 12 },
  rightColumn: { flex: 1, gap: 12 },
  tile: { flex: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  label: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  pressed: { opacity: 0.75 },
});
