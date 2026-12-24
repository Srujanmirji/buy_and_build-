import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ProductTileProps {
  photo: PhotoSource;
  name: string;
  /** Already formatted: "₹430 to ₹480". Leave it out when no seller has a price. */
  price?: string;
  /** What the price is for: "per 50 kg bag, incl. GST". */
  caption?: string;
  /** One more line, not drawn on `wide`: "3 sellers near you". */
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
  /** A second target on the card, such as "Enquire". Its `accessibilityLabel` should name the product. */
  action?: { label: string; onPress: () => void; accessibilityLabel?: string };
}

/** A product: its photo on the materials tint, then name, price and unit, and an optional button. */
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
  action,
}: ProductTileProps) {
  const c = useColors();
  const isWide = layout === 'wide';
  const isRow = layout === 'row';

  const picture = (
    <View style={[styles.photo, isRow ? styles.rowPhoto : { aspectRatio: isWide ? 1 / wideRatio : 178 / 158 }]}>
      <Photo source={photo} isOnPlate plateColor={c.materialsPale} emptyLabel="No photo" />
    </View>
  );
  const words = (
    <View style={[styles.words, isRow && styles.rowWords, isWide && styles.wideWords]}>
      <Text style={[isWide ? textStyles.heading : textStyles.labelSmall, { color: c.ink }]}>{name}</Text>
      {price ? <Text style={[isWide ? textStyles.title : textStyles.heading, { color: c.ink }]}>{price}</Text> : null}
      {/* Ink on the tint; slate is for the white cards. */}
      {caption ? <Text style={[textStyles.caption, { color: isWide ? c.ink : c.muted }]}>{caption}</Text> : null}
      {!isWide && note ? <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{note}</Text> : null}
    </View>
  );
  const button = action ? (
    <Button label={action.label} onPress={action.onPress} accessibilityLabel={action.accessibilityLabel} variant="secondary" />
  ) : null;

  const bordered = [styles.bordered, { backgroundColor: c.page, borderColor: c.line }];

  // As drawn, a row's button sits under its words, beside the photo.
  if (isRow) {
    return (
      <View style={[styles.card, styles.row, bordered]}>
        {/* The words are the button a screen reader meets; this only widens the touch. */}
        <Pressable
          onPress={onPress}
          accessible={false}
          focusable={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {picture}
        </Pressable>
        <View style={styles.rowColumn}>
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            style={({ pressed }) => [styles.rowTarget, pressed && styles.pressed]}
          >
            {words}
          </Pressable>
          {button}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        layout === 'tile' && styles.half,
        isWide ? { backgroundColor: c.materialsPale } : bordered,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [styles.grow, pressed && styles.pressed]}
      >
        {isWide ? words : picture}
        {isWide ? picture : words}
      </Pressable>
      {button ? <View style={isWide ? styles.wideAction : styles.tileAction}>{button}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  bordered: { borderWidth: 1 },
  half: { flex: 1 },
  grow: { flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  photo: { overflow: 'hidden' },
  rowPhoto: { width: 104, height: 116, borderRadius: radius.control, borderCurve: 'continuous' },
  words: { padding: 12, gap: 2 },
  rowWords: { padding: 0 },
  wideWords: { padding: 18 },
  note: { marginTop: 6 },
  tileAction: { padding: 12, paddingTop: 0 },
  rowColumn: { flex: 1, gap: 8 },
  rowTarget: { minHeight: 48, justifyContent: 'center' },
  wideAction: { position: 'absolute', right: 16, bottom: 16, minWidth: 116 },
  pressed: { opacity: 0.75 },
});
