import { Image, Pressable, StyleSheet, Text, View, type AccessibilityState } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { radius, textStyles, tileLabelMaxScale, type Palette } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Picture } from './Picture';

type Category = OwnerListingDraft['category'];

interface CategoryTilesProps {
  /** The first is drawn large, the rest in a row under it. */
  options: readonly { id: Category; label: string }[];
  value: Category;
  onChange: (value: Category) => void;
  /** True when the tiles open the page, standing on the header's tint: the large one is then white. */
  isFirst: boolean;
  isEditing: boolean;
}

/** What is being listed, each kind a picture. */
export function CategoryTiles({ options, value, onChange, isFirst, isEditing }: CategoryTilesProps) {
  const c = useColors();
  const [large, ...rest] = options;
  if (!large) return null;
  return (
    <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Property type">
      <Tile label={large.label} isOn={large.id === value} onPress={() => onChange(large.id)} style={[styles.large, { backgroundColor: isFirst ? c.page : c.propertiesPale }]}>
        {isFirst || isEditing ? <Picture name="villaCut" width="76%" style={styles.villa} /> : <Picture name="houseCut" width="63%" style={styles.house} />}
        <Text style={[textStyles.heading, styles.largeLabel, { color: c.ink }]}>{large.label}</Text>
      </Tile>
      <View style={styles.row}>
        {rest.map((option) => (
          <Tile key={option.id} label={option.label} isOn={option.id === value} onPress={() => onChange(option.id)} style={[styles.small, { backgroundColor: c.page }]}>
            <View style={[styles.picture, { backgroundColor: c.propertiesPale }]}>
              <SmallPicture id={option.id} isWide={rest.length === 2} />
            </View>
            <Text style={[textStyles.noteStrong, styles.smallLabel, { color: c.ink }]} maxFontSizeMultiplier={tileLabelMaxScale}>{option.label}</Text>
          </Tile>
        ))}
      </View>
    </View>
  );
}

/** `isWide` when there are only two small tiles: the building then stands at the left, not filling the width. */
function SmallPicture({ id, isWide }: { id: Category; isWide: boolean }) {
  if (id === 'commercial') {
    return <Picture name="officeCut" width={isWide ? '71%' : '86%'} style={[styles.office, isWide && styles.officeWide]} />;
  }
  if (id === 'plot' && PICTURES.plot !== null) return <Image source={PICTURES.plot} style={styles.cover} accessibilityIgnoresInvertColors />;
  return <Icon name="bed" size={40} />;
}

interface TileProps {
  label: string;
  isOn: boolean;
  onPress: () => void;
  style: (object | false)[];
  children: React.ReactNode;
}

const border = (c: Palette, isOn: boolean) => ({ borderWidth: isOn ? 2 : 1, borderColor: isOn ? c.ink : c.controlLine });

function Tile({ label, isOn, onPress, style, children }: TileProps) {
  const c = useColors();
  const state: AccessibilityState = { selected: isOn, checked: isOn };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={state}
      style={({ pressed }) => [...style, border(c, isOn), pressed && styles.pressed]}
    >
      {children}
      {isOn ? (
        <View style={[styles.check, { backgroundColor: c.ink }]}>
          <Icon name="check" size={16} color={c.onInk} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tiles: { gap: 10 },
  large: { height: 176, overflow: 'hidden', borderRadius: radius.card, borderCurve: 'continuous' },
  villa: { position: 'absolute', right: -6, bottom: -2 },
  house: { position: 'absolute', right: 14, bottom: 2 },
  largeLabel: { position: 'absolute', left: 18, top: 18 },
  row: { flexDirection: 'row', gap: 10 },
  small: { flex: 1, overflow: 'hidden', borderRadius: radius.card, borderCurve: 'continuous' },
  picture: { height: 92, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  office: { position: 'absolute', bottom: -4 },
  officeWide: { left: 8 },
  cover: { width: '100%', height: '100%' },
  smallLabel: { paddingVertical: 10, paddingHorizontal: 4, textAlign: 'center' },
  check: { position: 'absolute', right: 10, top: 10, width: 26, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
