import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type DimensionValue } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { PICTURES, type PictureName } from '@/features/ui/pictures';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { fonts, minTouch, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The pieces page 2 repeats across the Sell, Leads and listings pages. Widths are as drawn at 412. */

/** A cut-out at its drawn width. `crop` is how much of its foot the drawing leaves off. */
export function Art({ name, width, crop = 0 }: { name: PictureName; width: number; crop?: number }) {
  const source = PICTURES[name];
  const size = source === null ? null : Image.resolveAssetSource(source);
  const height = (width * scale) / (size ? size.width / size.height : 1);
  return (
    <View style={[styles.art, { width: width * scale, height: height - crop * scale }]}>
      <CutOut name={name} height={height} />
    </View>
  );
}

export interface LinkRow {
  title: string;
  /** The grey word before the arrow: "See all". */
  value: string;
  onPress: () => void;
}

/** A bordered card of rows that open the seller's other pages. */
export function LinkRows({ rows }: { rows: readonly LinkRow[] }) {
  const c = useColors();
  return (
    <View style={[styles.rows, { borderColor: c.line, backgroundColor: c.page }]}>
      {rows.map((row, index) => (
        <Pressable
          key={row.title}
          onPress={row.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${row.title}, ${row.value}`}
          style={({ pressed }) => [
            styles.row,
            index > 0 && [styles.rule, { borderColor: c.line }],
            pressed && styles.pressed,
          ]}
        >
          <Text style={[textStyles.body, styles.rowTitle, { color: c.ink }]}>{row.title}</Text>
          <Text style={[textStyles.bodySmall, styles.rowValue, { color: c.muted }]}>
            {row.value}
          </Text>
          <Icon name="chevronRight" size={18} color={c.ink} />
        </Pressable>
      ))}
    </View>
  );
}

/** How many asked and how many are live: the first tile is wider, and blue on the agent's page. */
export function SellCounts({
  asked,
  live,
  isStrong = false,
}: {
  asked: string;
  live: number;
  isStrong?: boolean;
}) {
  const c = useColors();
  const tiles = [
    { value: asked, label: 'people asked for your number this month', flex: 1.7 },
    { value: String(live), label: 'listings live', flex: 1 },
  ];
  return (
    <View style={styles.counts}>
      {tiles.map((tile, index) => (
        <View
          key={tile.label}
          accessible
          accessibilityLabel={`${tile.value} ${tile.label}`}
          style={[
            styles.count,
            {
              flex: tile.flex,
              backgroundColor: isStrong && index === 0 ? c.properties : c.propertiesPale,
            },
          ]}
        >
          <Text style={[textStyles.titleSmall, { color: c.ink }]}>{tile.value}</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>{tile.label}</Text>
        </View>
      ))}
    </View>
  );
}

export interface PromoTileProps {
  title: string;
  message: string;
  tone: SectionTone;
  art: PictureName;
  artWidth: number;
  /** Which side the picture stands at, and how far in from it. */
  artSide: 'left' | 'right';
  artInset: number;
  /** How much of the picture's foot runs off the tile. */
  artCrop: number;
  minHeight: number;
  /** `half`: two up on Sell. `full`: one across, with bigger words. */
  size: 'half' | 'full';
  messageWidth?: DimensionValue;
  /** The picture stands beside the words, not under them. */
  isArtBeside?: boolean;
  onPress: () => void;
}

/** "requirements", the longest word on a half tile, in heading ems. */
const TITLE_WORD_EMS = 6.5;

/** A tinted tile with a cut-out: "Buyer requirements", "List your business". */
export function PromoTile(props: PromoTileProps) {
  const c = useColors();
  const isFull = props.size === 'full';
  const padding = isFull ? 18 : 16;
  const { fontScale } = useWindowDimensions();
  // Half tiles share a row only while the longest title word fits; then each takes a row.
  const halfBasis = TITLE_WORD_EMS * textStyles.heading.fontSize * fontScale + 2 * padding;
  const inset = props.artInset * scale;
  // A picture beside the words is placed from the tile's edge; one in the flow, from inside its padding.
  const artPlace = props.isArtBeside
    ? [styles.beside, { [props.artSide]: inset }]
    : [
        styles.foot,
        props.artSide === 'left'
          ? { alignSelf: 'flex-start' as const, marginLeft: inset - padding }
          : { alignSelf: 'flex-end' as const, marginRight: inset - padding },
      ];
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${props.title}, ${props.message}`}
      style={({ pressed }) => [
        styles.promo,
        !isFull && [styles.half, { flexBasis: halfBasis }],
        {
          padding,
          paddingBottom: 0,
          minHeight: props.minHeight * scale,
          backgroundColor: toneColors(props.tone).pale,
        },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[isFull ? textStyles.titleSmall : textStyles.heading, { color: c.ink }]}>
        {props.title}
      </Text>
      <Text
        style={[
          isFull ? textStyles.bodySmall : textStyles.note,
          isFull ? styles.fullMessage : styles.halfMessage,
          { color: c.ink, maxWidth: props.messageWidth },
        ]}
      >
        {props.message}
      </Text>
      {/* In the flow, so large text makes the tile taller instead of running under the picture. */}
      <View style={artPlace}>
        <Art name={props.art} width={props.artWidth} crop={props.artCrop} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  art: { overflow: 'hidden' },
  rows: { paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 56, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { borderTopWidth: 1 },
  rowTitle: { flex: 1, fontFamily: fonts.medium },
  rowValue: { maxWidth: '50%', textAlign: 'right' },
  counts: { flexDirection: 'row', gap: 8 },
  count: {
    minHeight: minTouch,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  promo: { overflow: 'hidden', borderRadius: radius.card, borderCurve: 'continuous' },
  half: { flexGrow: 1 },
  halfMessage: { marginTop: 4 },
  fullMessage: { marginTop: 6 },
  foot: { marginTop: 'auto' },
  beside: { position: 'absolute', bottom: 0 },
  pressed: { opacity: 0.75 },
});
