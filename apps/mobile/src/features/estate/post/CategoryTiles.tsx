import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { radius, textStyles, tileLabelMaxScale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

type Category = OwnerListingDraft['category'];

/** What each kind is called on its tile, and in a row of four. */
const NAMES: Record<Category, { full: string; short: string }> = {
  residential: { full: 'Home', short: 'Home' },
  commercial: { full: 'Shop or office', short: 'Office' },
  pg: { full: 'PG', short: 'PG' },
  plot: { full: 'Plot or land', short: 'Land' },
};

const SOURCES = { residential: PICTURES.villa, commercial: PICTURES.commercial_office, pg: PICTURES.pg, plot: PICTURES.plot };

interface CategoryTilesProps {
  options: readonly { id: Category; label: string }[];
  value: Category;
  onChange: (value: Category) => void;
  /** All in one row, where something else opens the page. */
  isRow: boolean;
}

/** What is being listed, each kind a picture. */
export function CategoryTiles({ options, value, onChange, isRow }: CategoryTilesProps) {
  return (
    <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Property type">
      {options.map(({ id, label }) => (
        <Tile
          key={id}
          id={id}
          label={label}
          name={isRow && options.length > 3 ? NAMES[id].short : NAMES[id].full}
          isOn={id === value}
          isRow={isRow}
          onPress={() => onChange(id)}
        />
      ))}
    </View>
  );
}

interface TileProps {
  id: Category;
  label: string;
  name: string;
  isOn: boolean;
  isRow: boolean;
  onPress: () => void;
}

function Tile({ id, label, name, isOn, isRow, onPress }: TileProps) {
  const c = useColors();
  const source = SOURCES[id];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${name}, ${label}`}
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [
        styles.tile,
        isRow ? styles.inRow : styles.half,
        { backgroundColor: isOn ? c.tint : c.page, borderColor: isOn ? c.accent : c.controlLine },
        isOn && styles.on,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.picture, { height: isRow ? 60 : 110, backgroundColor: c.tint }]}>
        {source ? <Image source={source} style={styles.cover} accessibilityIgnoresInvertColors /> : <Icon name="bed" size={isRow ? 28 : 40} color={c.ink} />}
        {isOn && isRow ? (
          <View style={[styles.check, { backgroundColor: c.action }]}>
            <Icon name="check" size={14} color={c.onAction} />
          </View>
        ) : null}
      </View>
      <View style={styles.words}>
        <Text style={[isRow ? textStyles.noteStrong : textStyles.label, styles.name, { color: c.ink }]} maxFontSizeMultiplier={tileLabelMaxScale}>
          {name}
        </Text>
        {isOn && !isRow ? <Icon name="check" size={18} color={c.ink} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { padding: 6, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  half: { flexBasis: '45%', flexGrow: 1 },
  inRow: { flex: 1, minWidth: 0 },
  // The thicker line takes its room from the padding, so nothing moves.
  on: { borderWidth: 2, padding: 5 },
  picture: { overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  cover: { width: '100%', height: '100%' },
  check: { position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 8 },
  name: { flex: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
});
