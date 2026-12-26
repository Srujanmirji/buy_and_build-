import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SellerCompareCard } from './CompareSellers';
import { SELLER_SORTS, type ProductSellersState, type SellerSort } from './sellerOffers';

interface ProductSellersProps {
  /** Without a pincode or a seller the page says so itself, so those show nothing here. */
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
        <OverlapCard>
          <Text style={[textStyles.body, { color: c.ink }]} accessibilityRole="alert">
            Prices could not be loaded.
          </Text>
          <View style={styles.retry}>
            <TextLink label="Try again" variant="strong" onPress={retry} />
          </View>
        </OverlapCard>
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
        <View style={styles.sort} accessibilityRole="radiogroup" accessibilityLabel="Sort sellers">
          {sorts.map(({ value, label }) => (
            <Chip key={value} role="radio" label={label} isSelected={value === sort} onPress={() => setSort(value)} />
          ))}
        </View>
      ) : null}
      <View style={styles.cards}>
        {cards.map((seller) => (
          <SellerCompareCard key={seller.id} seller={seller} unit={unit} onEnquire={() => onEnquire(seller.id)} />
        ))}
        <Text style={[textStyles.note, { color: c.muted }]}>Sellers you ask get your name and number, and call you back.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 20 },
  sort: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cards: { marginTop: 12, gap: 10 },
  retry: { alignItems: 'flex-start' },
});
