import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import type { NearbySeller } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { rangeLabel } from './enquiry';
import { useSellersNearby } from './useMarketplace';

/** "Sri Basaveshwar Traders" → "SB": the shop's mark until shops have logos. */
function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => /^[A-Za-z]/.test(word));
  return (
    words
      .slice(0, 2)
      .map((word) => word[0])
      .join('') || name.slice(0, 2)
  ).toUpperCase();
}

/**
 * Sellers near you, on the Materials home: each shop that delivers to the
 * buyer's pincode, three of its products with their ranges, Enquire and See
 * all. Swiped sideways, so the product list below stays where it was.
 *
 * It says nothing without a pincode, and nothing when nobody delivers there:
 * the list under it already explains both.
 */
export function SellersNearYou({
  pincode,
  onEnquire,
}: {
  pincode: string | null;
  onEnquire: (seller: { id: string; businessName: string }) => void;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { data, error, isPending, refetch } = useSellersNearby(pincode);

  if (pincode === null) return null;
  if (!isPending && !error && (data?.items.length ?? 0) === 0) return null;

  const cardWidth = Math.min(320, width - 64);

  return (
    <View style={styles.section}>
      <Text style={[textStyles.section, { color: c.ink }]} accessibilityRole="header">
        Sellers near you
      </Text>
      <Text style={[textStyles.footnote, { color: c.muted }]}>
        Shops that deliver to {pincode}. Enquire with one, or see everything they sell.
      </Text>

      {isPending ? (
        <LoadingSkeleton label="Loading sellers near you" variant="small" count={2} />
      ) : null}

      {error ? (
        <View style={styles.error}>
          <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert">
            {error.message}
          </Text>
          <Button label="Try again" onPress={() => void refetch()} variant="secondary" />
        </View>
      ) : null}

      {data ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cards}
        >
          {data.items.map((seller) => (
            <SellerCard
              key={seller.id}
              seller={seller}
              width={cardWidth}
              onEnquire={() => onEnquire(seller)}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

function SellerCard({
  seller,
  width,
  onEnquire,
}: {
  seller: NearbySeller;
  width: number;
  onEnquire: () => void;
}) {
  const c = useColors();

  return (
    <View style={[styles.card, { width, backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={styles.head}>
        <View style={[styles.mark, { backgroundColor: c.actionPale }]}>
          <Text style={[textStyles.headline, { color: c.actionText }]}>
            {initials(seller.businessName)}
          </Text>
        </View>
        <View style={styles.headWords}>
          <Text style={[textStyles.headline, { color: c.ink }]} numberOfLines={1}>
            {seller.businessName}
          </Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>
            Verified seller · {seller.productCount}{' '}
            {seller.productCount === 1 ? 'product' : 'products'}
          </Text>
        </View>
      </View>

      {seller.categories.length > 0 ? (
        <Text style={[textStyles.caption, { color: c.muted }]} numberOfLines={1}>
          {seller.categories.map((category) => category.name).join(' · ')}
        </Text>
      ) : null}

      <View style={[styles.products, { borderColor: c.border }]}>
        {seller.products.map((product) => (
          <View key={product.skuCode} style={styles.product}>
            <Text style={[textStyles.footnote, { color: c.ink }]} numberOfLines={1}>
              {product.name}
            </Text>
            <Text style={[textStyles.caption, { color: c.muted }]}>
              {rangeLabel(product.priceRange, product.unit)}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Enquire" onPress={onEnquire} />
        </View>
        <View style={styles.action}>
          <Button
            label={`See all ${seller.productCount}`}
            onPress={() => router.push(`/shop/${seller.id}`)}
            variant="secondary"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8, marginTop: 8 },
  error: { gap: 8 },
  cards: { gap: 12, paddingVertical: 4 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headWords: { flex: 1 },
  products: { borderTopWidth: 1, paddingTop: 8, gap: 8 },
  product: { gap: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
});
