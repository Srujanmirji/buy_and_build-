import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ProductTileProps {
  photo: PhotoSource;
  name: string;
  /** Already formatted: "₹430 – ₹480". Leave it out when no seller has a price. */
  price?: string;
  /** What the price is for: "per 50 kg bag, incl. GST". */
  caption?: string;
  /** One more line, only in `row`: "3 sellers near you". */
  note?: string;
  onPress: () => void;
  /**
   * `tile`: fills its half of a row; put two in a row with a 12 gap.
   * `wide`: the full width, with a larger price (Shop). `row`: photo at the left (Material search).
   */
  layout?: 'tile' | 'wide' | 'row';
  /** Height over width of the `wide` photo: 264/372, or 1 for a square product shot. */
  wideRatio?: number;
  /** The words on screen by default. */
  accessibilityLabel?: string;
}

/** A product: its photo on a light plate, then name, price and unit (SPEC 4.18, 4.19). */
export function ProductTile({
  photo,
  name,
  price,
  caption,
  note,
  onPress,
  layout = 'tile',
  wideRatio = 264 / 372,
  accessibilityLabel,
}: ProductTileProps) {
  const c = useColors();
  // The photo that failed, not a flag, so a new photo in the same place gets its own try.
  const [failed, setFailed] = useState<PhotoSource>(null);
  const isWide = layout === 'wide';
  const isRow = layout === 'row';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [isRow ? styles.row : styles.column, layout === 'tile' && styles.half, pressed && styles.pressed]}
    >
      <View style={[styles.photo, isRow ? styles.rowPhoto : isWide ? { aspectRatio: 1 / wideRatio } : styles.tilePhoto]}>
        {photo === null || photo === failed ? (
          <View style={[styles.noPhoto, { backgroundColor: c.surface }]}>
            <Text style={[textStyles.caption, { color: c.muted }]}>No photo</Text>
          </View>
        ) : (
          <Photo source={photo} isOnPlate onFail={() => setFailed(photo)} />
        )}
      </View>
      <View style={[styles.words, isRow && styles.rowWords, isWide && styles.wideWords]}>
        <Text style={[isWide ? textStyles.headingLight : textStyles.body, { color: c.ink }]}>{name}</Text>
        {price ? <Text style={[isWide ? textStyles.title : textStyles.heading, { color: c.ink }]}>{price}</Text> : null}
        {caption ? <Text style={[textStyles.caption, { color: c.muted }]}>{caption}</Text> : null}
        {isRow && note ? <Text style={[textStyles.caption, styles.note, { color: c.inkSoft }]}>{note}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  column: { alignSelf: 'stretch' },
  half: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  photo: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  tilePhoto: { aspectRatio: 180 / 216 },
  rowPhoto: { width: 144, height: 168 },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  words: { marginTop: 14, gap: 2 },
  wideWords: { marginTop: 16 },
  rowWords: { flex: 1, marginTop: 0 },
  note: { marginTop: 10 },
  pressed: { opacity: 0.75 },
});
