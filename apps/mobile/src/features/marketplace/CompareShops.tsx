import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SellerCompareCard } from './CompareSellers';
import { SELLER_SORTS, type SellerCard, type SellerSort } from './sellerOffers';

interface CompareShopsProps {
  cards: readonly SellerCard[];
  sort: SellerSort;
  setSort: (sort: SellerSort) => void;
  unit: string;
  /** An enquiry to that shop alone. */
  onEnquire: (sellerId: string) => void;
}

/**
 * Every shop near the buyer with their own price, GST included, cheapest first
 * and out of stock last. No phone numbers here: those come through an enquiry.
 */
export function CompareShops({ cards, sort, setSort, unit, onEnquire }: CompareShopsProps) {
  const c = useColors();
  // The third order is offered only when a shop has said how soon they dispatch.
  const sorts = SELLER_SORTS.filter(
    ({ value }) => value !== 'dispatch' || cards.some((card) => card.dispatch !== null),
  );
  return (
    <View style={styles.cards}>
      {cards.length > 1 ? (
        <View style={styles.sort} accessibilityRole="radiogroup" accessibilityLabel="Sort shops">
          {sorts.map(({ value, label }) => (
            <Chip
              key={value}
              role="radio"
              label={label}
              isSelected={value === sort}
              onPress={() => setSort(value)}
            />
          ))}
        </View>
      ) : null}
      {cards.map((seller) => (
        <SellerCompareCard
          key={seller.id}
          seller={seller}
          unit={unit}
          onEnquire={() => onEnquire(seller.id)}
        />
      ))}
      <Text style={[textStyles.note, { color: c.muted }]}>
        Shops you ask get your name and number, and call you back.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { marginTop: 12, gap: 10 },
  sort: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
