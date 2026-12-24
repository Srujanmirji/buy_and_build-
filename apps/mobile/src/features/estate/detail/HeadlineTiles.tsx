import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Fact, HeadlineTile } from './detailModel';

/** Past this many characters, three tiles take their words' width instead of equal shares. */
const SHORT_VALUE = 5;

/** Narrower than this, or with larger text, equal shares would break "Bathrooms" in the middle. */
const EQUAL_SHARES_FROM = 375;

/** The large figures under the price, and a rental's deposit and maintenance outlined below them. */
export function HeadlineTiles({ tiles, money }: { tiles: readonly HeadlineTile[]; money: readonly Fact[] }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Sized by its words, a tile that no longer fits drops to a second line.
  const isTight = width < EQUAL_SHARES_FROM || fontScale > 1;
  const isByWords = isTight || (tiles.length === 3 && tiles.some((tile) => tile.value.length > SHORT_VALUE));
  if (tiles.length === 0 && money.length === 0) return null;
  return (
    <View style={styles.block}>
      {tiles.length > 0 ? (
        <View style={styles.row}>
          {tiles.map((tile) => (
            <Tile
              key={tile.label}
              {...tile}
              style={[
                { flexGrow: tile.isWide ? 1.35 : 1, flexBasis: isByWords ? 'auto' : 0 },
                { backgroundColor: tile.isStrong ? c.properties : c.propertiesPale },
              ]}
            />
          ))}
        </View>
      ) : null}
      {money.length > 0 ? (
        <View style={styles.row}>
          {money.map((fact) => (
            <Tile key={fact.label} {...fact} // These labels wrap between words, so only larger text needs them on lines of their own.
              style={[styles.outlined, { flexBasis: fontScale > 1 ? 'auto' : 0, borderColor: c.ink }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Tile({ value, label, style }: Fact & { style: React.ComponentProps<typeof View>['style'] }) {
  const c = useColors();
  return (
    <View style={[styles.tile, style]} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={[textStyles.title, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[textStyles.note, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: 18, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexShrink: 1, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.tile, borderCurve: 'continuous' },
  outlined: { flexGrow: 1, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1.5 },
});
