import { StyleSheet, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { useLocation } from '@/features/location/locationStore';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { ShelfTile } from './ShelfCards';
import { relatedCards } from './shelfLayout';
import { useShelf } from './useCatalogue';

const SHOWN = 4;

/** A few more from the same category, for this pincode. An extra: nothing at all while it loads, if it fails or with none to show. */
export function AlsoNeed({ product }: { product: Sku }) {
  const { pincode } = useLocation();
  const shelf = useShelf({ q: '', category: product.category });
  const shown = relatedCards(shelf.data ?? [], product, SHOWN);
  const rows = [shown.slice(0, 2), shown.slice(2)].filter((row) => row.length > 0);
  if (rows.length === 0) return null;

  return (
    <View style={styles.all}>
      <SectionTitle title="You may also need" />
      {rows.map((row) => (
        <View key={row[0]?.group.id} style={styles.pair}>
          {row.map((card) => (
            <ShelfTile key={card.group.id} card={card} pincode={pincode} />
          ))}
          {row.length < 2 ? <View style={styles.half} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { marginTop: 16, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  // As wide as a tile, whose padding counts.
  half: { flex: 1, padding: 8 },
});
