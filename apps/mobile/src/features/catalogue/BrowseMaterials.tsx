import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EnquireTarget } from '@/features/marketplace/enquiry';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { SearchPill } from '@/features/ui/SearchPill';
import { pageEdge } from '@/lib/theme';
import { browseChips, type ShownCategory } from './categoryList';
import type { ShelfCard } from './grouping';
import { openMaterialSearch } from './openMaterialSearch';
import { ShelfTile } from './ShelfCards';
import { pricedFirst } from './shelfLayout';

const SHOWN = 2;

interface BrowseMaterialsProps {
  cards: readonly ShelfCard[];
  categories: readonly ShownCategory[];
  pincode: string | null;
  onEnquire: (target: EnquireTarget) => void;
}

/** Under the shops: search, the category chips, two materials and the way to the rest. */
export function BrowseMaterials({ cards, categories, pincode, onEnquire }: BrowseMaterialsProps) {
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const shown = pricedFirst(cards, SHOWN);

  return (
    <View>
      <View style={sides}>
        <SearchPill placeholder="Product, brand or code" onPress={() => openMaterialSearch('shop', { isTyping: true })} />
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
      <View style={sides}>
        <View style={styles.pair}>
          {shown.map((card) => (
            <ShelfTile key={card.group.id} card={card} pincode={pincode} onEnquire={onEnquire} isSearch />
          ))}
          {shown.length < SHOWN ? <View style={styles.half} /> : null}
        </View>
        <View style={styles.all}>
          <Button label="See all materials" variant="quiet" onPress={() => openMaterialSearch('shop')} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginTop: 16 },
  line: { gap: 8 },
  pair: { marginTop: 16, flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  all: { marginTop: 12 },
});
