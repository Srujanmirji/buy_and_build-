import { StyleSheet, Text, View } from 'react-native';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { Segmented } from '@/features/ui/Segmented';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SellerCompareCard } from './CompareSellers';
import { SELLER_SORTS, type ProductSellersState, type SellerSort } from './sellerOffers';

interface ProductSellersProps {
  /** Without a pincode or a seller the page draws its own house, so those show nothing here. */
  state: ProductSellersState;
  sort: SellerSort;
  setSort: (sort: SellerSort) => void;
  retry: () => void;
  pincode: string | null;
  unit: string;
  /** An enquiry to that seller alone. */
  onEnquire: (sellerId: string) => void;
}

/**
 * Every seller near the buyer with their own price, GST included, cheapest
 * first and out of stock last. No phone numbers here: those come through an
 * enquiry.
 */
export function ProductSellers({ state, sort, setSort, retry, pincode, unit, onEnquire }: ProductSellersProps) {
  const c = useColors();

  if (state.kind === 'loading') {
    return (
      <View style={styles.section}>
        <LoadingSkeleton label="Loading sellers" variant="row" count={3} />
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={styles.section}>
        <SectionTitle title="Sellers near you" />
        <Text style={[textStyles.body, { color: c.muted }]} accessibilityRole="alert">
          Prices could not be loaded.
        </Text>
        <View style={styles.retry}>
          <TextLink label="Try again" variant="strong" onPress={retry} />
        </View>
      </View>
    );
  }

  if (state.kind !== 'ready') return null;
  const { cards } = state;
  // The third order is offered only when a seller has said how soon they dispatch.
  const sorts = SELLER_SORTS.filter(({ value }) => value !== 'dispatch' || cards.some((card) => card.dispatch !== null));

  return (
    <View style={styles.section}>
      <SectionTitle title={`${cards.length} ${cards.length === 1 ? 'seller' : 'sellers'} near ${pincode}`} />
      {cards.length > 1 ? (
        <View style={styles.sort}>
          <Segmented
            accessibilityLabel="Sort sellers"
            options={sorts.map(({ value, label }) => ({ id: value, label }))}
            selected={sort}
            onSelect={setSort}
          />
        </View>
      ) : null}
      <View style={styles.cards}>
        {cards.map((seller) => (
          <SellerCompareCard key={seller.id} seller={seller} unit={unit} onEnquire={() => onEnquire(seller.id)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 36 },
  sort: { marginTop: 14 },
  cards: { marginTop: 12, gap: 10 },
  retry: { alignItems: 'flex-start' },
});
