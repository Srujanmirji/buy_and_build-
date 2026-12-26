import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EnquireTarget } from '@/features/marketplace/enquiry';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge } from '@/lib/theme';
import { browseChips, type ShownCategory } from './categoryList';
import type { ShelfCard } from './grouping';
import { openMaterialSearch } from './openMaterialSearch';
import { ShelfTile } from './ShelfCards';
import { pricedFirst } from './shelfLayout';

const SHOWN = 4;

interface BrowseMaterialsProps {
  cards: readonly ShelfCard[];
  categories: readonly ShownCategory[];
  pincode: string | null;
  onEnquire: (target: EnquireTarget) => void;
}

/** The category chips, four materials and the way to the rest. */
export function BrowseMaterials({ cards, categories, pincode, onEnquire }: BrowseMaterialsProps) {
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const shown = pricedFirst(cards, SHOWN);
  const rows = [shown.slice(0, 2), shown.slice(2)].filter((row) => row.length > 0);

  return (
    <View>
      <View style={sides}>
        <SectionTitle title="More on the shelves" />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chips}
        contentContainerStyle={[styles.line, sides]}
        accessibilityLabel="Category"
      >
        <Chip label="All" isSelected onPress={() => openMaterialSearch('shop')} />
        {browseChips(categories, null).map((each) => (
          <Chip key={each.slug} label={each.name} isSelected={false} onPress={() => openMaterialSearch('shop', { category: each.slug })} />
        ))}
      </ScrollView>
      <View style={[styles.rows, sides]}>
        {rows.map((row) => (
          <View key={row[0]?.group.id} style={styles.pair}>
            {row.map((card) => (
              <ShelfTile key={card.group.id} card={card} pincode={pincode} onEnquire={onEnquire} />
            ))}
            {row.length < 2 ? <View style={styles.half} /> : null}
          </View>
        ))}
        <Button label="See all materials" variant="secondary" onPress={() => openMaterialSearch('shop')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginTop: 10 },
  line: { gap: 8 },
  rows: { marginTop: 12, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  // As wide as a tile, whose padding counts.
  half: { flex: 1, padding: 8 },
});
