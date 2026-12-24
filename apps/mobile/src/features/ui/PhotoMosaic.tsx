import { Pressable, StyleSheet, View } from 'react-native';
import { Photo } from '@/features/ui/Photo';
import { pageEdge } from '@/lib/theme';
import { galleryRows } from './photoRows';

export interface PhotoMosaicProps {
  photos: readonly string[];
  /** Called with the photo's place in `photos`, from 0. */
  onOpen: (index: number) => void;
  /** How many of the home's photos come before these, so "Photo 2 of 5" counts them. `onOpen` still counts from 0. */
  before?: number;
  /** `preview`: the first three (Property). `gallery`: every photo, one large then pairs (Photos). */
  layout?: 'preview' | 'gallery';
  /** What each one is, read out as "Photo 2 of 8. Opens full screen". */
  noun?: 'Photo' | 'Floor plan';
  /** The side padding of the parent, which this pulls itself out of to reach the screen's edges. */
  bleed?: number;
}

/** Photos edge to edge with thin gaps and square corners (SPEC 4.22). Draws nothing without photos. */
export function PhotoMosaic({ photos, onOpen, before = 0, layout = 'preview', noun = 'Photo', bleed = pageEdge }: PhotoMosaicProps) {
  const tile = (index: number) => (
    <Pressable
      key={index}
      onPress={() => onOpen(index)}
      accessibilityRole="button"
      accessibilityLabel={`${noun} ${before + index + 1} of ${before + photos.length}. Opens full screen`}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Photo source={photos[index] ?? null} />
    </Pressable>
  );
  const frame = [styles.mosaic, { marginHorizontal: -bleed }];
  if (photos.length === 0) return null;

  if (layout === 'preview') {
    return (
      <View style={frame}>
        <View style={[styles.row, { aspectRatio: 412 / 324 }]}>
          <View style={{ flex: 220 }}>{tile(0)}</View>
          {photos.length > 1 ? (
            <View style={[styles.stack, { flex: 188 }]}>
              {tile(1)}
              {photos.length > 2 ? tile(2) : null}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={frame}>
      {galleryRows(photos.length).map((row) => (
        <View key={row.tiles[0]?.index} style={[styles.row, { aspectRatio: 412 / row.height }]}>
          {row.tiles.map(({ index, share }) => (
            <View key={index} style={{ flex: share }}>
              {tile(index)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mosaic: { gap: 4 },
  row: { flexDirection: 'row', gap: 4 },
  stack: { gap: 4 },
  tile: { flex: 1, overflow: 'hidden' },
  pressed: { opacity: 0.75 },
});
