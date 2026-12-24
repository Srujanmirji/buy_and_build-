import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { canEnquire, type EnquireTarget } from '@/features/marketplace/enquiry';
import { oneOf, packOf } from '@/features/marketplace/productWords';
import { Button } from '@/features/ui/Button';
import type { Crop } from '@/features/ui/CroppedPicture';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { minTouch, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CategoryPicture, CROPS } from './CategoryPicture';
import type { ShownCategory } from './categoryList';
import { CutSteel } from './CutSteel';
import type { ShelfCard } from './grouping';
import { openMaterialSearch } from './openMaterialSearch';
import { CardPhoto } from './ShelfCards';
import { isEstimate, shelfNote, shelfPrice } from './shelfLayout';

const COLUMNS = 3;
/** The home crops these two a little differently from the Categories page. */
const HOME_CROPS: Readonly<Record<string, Crop>> = { walling: { x: 0.72, y: 0.6 }, electrical: { x: 0.72, y: 0 } };

interface BuildingWithProps {
  lead: ShelfCard | null;
  categories: readonly ShownCategory[];
  pincode: string | null;
  /** The page has not asked for a pincode higher up, so the large card does. */
  asksPincode: boolean;
  onEnquire: (target: EnquireTarget) => void;
}

/** "What are you building with?": one material large, then the categories as picture tiles. */
export function BuildingWith({ lead, categories, pincode, asksPincode, onEnquire }: BuildingWithProps) {
  return (
    <View>
      <View style={styles.title}>
        <SectionTitle title="What are you building with?" />
      </View>
      {lead ? <Lead card={lead} pincode={pincode} asksPincode={asksPincode} onEnquire={onEnquire} /> : null}
      <CategoryTiles categories={categories} />
    </View>
  );
}

function Lead({ card, pincode, asksPincode, onEnquire }: Omit<BuildingWithProps, 'lead' | 'categories'> & { card: ShelfCard }) {
  const c = useColors();
  const { product, sellerCount } = card.group;
  const { price } = shelfPrice(card, pincode);
  // One size's pack must not speak for a range across sizes.
  const pack = card.moreOptions > 0 ? null : packOf(product.unit, product.specification);
  const gst = isEstimate(card) ? 'estimated price incl. GST' : 'including GST';
  const unit = price && card.priceRange ? `${oneOf(pack ?? product.unit)}, ${gst}` : null;
  // What stands in for a price: the way to get one, or that nobody near sells it.
  const note = pincode === null ? (asksPincode ? 'Set your pincode to see prices near you' : null) : price ? null : shelfNote(card, pincode, false);
  const open = () => router.push(`/material/${product.skuCode}`);
  // The sheet names the exact size it is about, also on a card that stands for several.
  const enquire = () => onEnquire({ product: { skuCode: product.skuCode, name: product.name, unit: product.unit } });

  return (
    <View style={[styles.lead, { backgroundColor: c.materialsPale }]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={[card.name, price, unit, note].filter(Boolean).join(', ')}
        style={({ pressed }) => [styles.leadTarget, pressed && styles.pressed]}
      >
        <View style={styles.leadWords}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{card.name}</Text>
          {price ? (
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              <Text style={textStyles.rowTitle}>{price}</Text>
              {unit ? ` ${unit}` : null}
            </Text>
          ) : null}
          {note ? <Text style={[textStyles.note, { color: c.ink }]}>{note}</Text> : null}
        </View>
        {product.category === 'steel' ? (
          <View style={styles.leadSteel}>
            <CutSteel width={316 * scale} />
          </View>
        ) : (
          <View style={styles.leadPicture}>
            <CardPhoto card={card} bag="foot" />
          </View>
        )}
      </Pressable>
      {!MATERIALS_ORDERING && canEnquire(pincode, sellerCount) ? (
        <View style={styles.enquire}>
          <Button label="Enquire" variant="secondary" onPress={enquire} accessibilityLabel={`Enquire about ${card.name}`} />
        </View>
      ) : null}
    </View>
  );
}

function CategoryTiles({ categories }: { categories: readonly ShownCategory[] }) {
  const c = useColors();
  // Null is "All categories", always last.
  const tiles: (ShownCategory | null)[] = [...categories, null];
  const rows = Array.from({ length: Math.ceil(tiles.length / COLUMNS) }, (_, row) => tiles.slice(row * COLUMNS, (row + 1) * COLUMNS));

  return (
    <View style={styles.grid}>
      {rows.map((row, index) => (
        <View key={index} style={styles.row}>
          {row.map((tile) =>
            tile ? (
              <Pressable
                key={tile.slug}
                onPress={() => openMaterialSearch('shop', { category: tile.slug })}
                accessibilityRole="button"
                accessibilityLabel={tile.name}
                style={({ pressed }) => [styles.tile, { backgroundColor: c.page, borderColor: c.line }, pressed && styles.pressed]}
              >
                <View style={styles.tilePicture}>
                  <CategoryPicture slug={tile.slug} crop={HOME_CROPS[tile.slug] ?? CROPS[tile.slug]} />
                </View>
                <View style={[styles.tileName, { backgroundColor: c.page }]}>
                  <Text style={[textStyles.noteStrong, { color: c.ink }]}>{tile.name}</Text>
                </View>
              </Pressable>
            ) : (
              <Pressable
                key="all"
                onPress={() => router.navigate('/categories')}
                accessibilityRole="button"
                accessibilityLabel="All categories"
                style={({ pressed }) => [styles.tile, styles.all, { backgroundColor: c.ink }, pressed && styles.pressed]}
              >
                <Icon name="grid" size={28} color={c.onInk} />
                <Text style={[textStyles.noteStrong, { color: c.onInk }]}>All categories</Text>
              </Pressable>
            ),
          )}
          {Array.from({ length: COLUMNS - row.length }, (_, spare) => (
            <View key={spare} style={styles.spare} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { minHeight: minTouch, justifyContent: 'center' },
  lead: { marginTop: 8, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  leadTarget: { minHeight: 244 * scale },
  leadWords: { paddingHorizontal: 18, paddingTop: 16, gap: 2 },
  leadPicture: { flexGrow: 1, minHeight: 150 * scale, marginTop: 8 },
  leadSteel: { marginTop: 'auto', marginBottom: 8 },
  enquire: { position: 'absolute', right: 16, bottom: 16, minWidth: 116 },
  grid: { marginTop: 12, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  tilePicture: { height: 88 * scale, overflow: 'hidden' },
  tileName: { flexGrow: 1, minHeight: 52, padding: 8, justifyContent: 'center' },
  all: { justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 14, borderWidth: 0 },
  spare: { flex: 1 },
  pressed: { opacity: 0.75 },
});
