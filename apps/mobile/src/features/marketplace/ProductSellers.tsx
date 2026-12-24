import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLocation } from '@/features/location/locationStore';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { oneOf } from './productWords';
import type { SellerCard } from './sellerOffers';
import { useProductSellers } from './useMarketplace';

interface ProductSellersProps {
  skuCode: string;
  unit: string;
  gstRateBp: number;
  onSetPincode: () => void;
}

/**
 * Every seller near the buyer with their own price, GST included, cheapest
 * first and out of stock last. A row opens the seller's shop. No phone numbers
 * here: those come through an enquiry.
 */
export function ProductSellers({ skuCode, unit, gstRateBp, onSetPincode }: ProductSellersProps) {
  const c = useColors();
  const { pincode } = useLocation();
  const { state, retry } = useProductSellers(skuCode, pincode, { unit, gstRateBp });

  if (state.kind === 'no-pincode') {
    return (
      <View style={styles.section}>
        <SectionTitle title="Sellers near you" />
        <Text style={[textStyles.body, styles.under, { color: c.muted }]}>
          Set your pincode to see the sellers near you and their prices.
        </Text>
        <View style={styles.rows}>
          <Button label="Set your pincode" variant="secondary" onPress={onSetPincode} />
        </View>
      </View>
    );
  }

  if (state.kind === 'loading') {
    return (
      <View style={styles.section} accessible accessibilityRole="progressbar" accessibilityLabel="Loading sellers">
        <View style={[styles.block, styles.blockTitle, { backgroundColor: c.surface }]} />
        <View style={[styles.block, styles.blockLine, { backgroundColor: c.surface }]} />
        <View style={[styles.block, styles.blockLine, { backgroundColor: c.surface }]} />
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={styles.section}>
        <SectionTitle title="Sellers near you" />
        <Text style={[textStyles.body, styles.under, { color: c.muted }]} accessibilityRole="alert">
          Prices could not be loaded.
        </Text>
        <View style={styles.retry}>
          <TextLink label="Try again" variant="strong" onPress={retry} />
        </View>
      </View>
    );
  }

  if (state.kind === 'none') {
    return (
      <View style={styles.section}>
        <SectionTitle title={`No seller near ${pincode} yet`} />
        <Text style={[textStyles.body, styles.under, { color: c.muted }]}>
          Nobody who serves your pincode sells this yet.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <SectionTitle title={`${state.cards.length} ${state.cards.length === 1 ? 'seller' : 'sellers'} near ${pincode}`} />
      <Text style={[textStyles.body, styles.under, { color: c.muted }]}>Price for {oneOf(unit)}, incl. GST</Text>
      <View style={styles.rows}>
        {state.cards.map((seller) => (
          <SellerRow key={seller.id} seller={seller} />
        ))}
      </View>
    </View>
  );
}

function SellerRow({ seller }: { seller: SellerCard }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push(`/shop/${seller.id}`)}
      accessibilityRole="button"
      accessibilityHint="Opens their shop"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.ink }]}>{seller.name}</Text>
        <Text style={[textStyles.body, { color: c.muted }]}>{seller.inStock ? 'In stock' : 'Out of stock now'}</Text>
      </View>
      <View style={styles.price}>
        {seller.price ? <Text style={[textStyles.heading, { color: c.ink }]}>{seller.price}</Text> : null}
        <Icon name="chevronRight" size={20} color={c.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 48 },
  under: { marginTop: 4 },
  rows: { marginTop: 20, gap: 12 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 16 },
  words: { flex: 1, gap: 2 },
  price: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.75 },
  retry: { alignItems: 'flex-start' },
  block: { borderRadius: radius.pill },
  blockTitle: { width: '70%', height: 24 },
  blockLine: { width: '90%', height: 18, marginTop: 28 },
});
