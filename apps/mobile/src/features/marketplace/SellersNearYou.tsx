import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useSellersNearby } from './useMarketplace';

/**
 * Each shop that serves the buyer's pincode, at the end of the Materials home:
 * the design does not draw it. A row opens the shop, where Enquire is.
 *
 * It says nothing without a pincode, while it loads, or when nobody delivers
 * there: nothing sits below it to move, and search says when a product has no
 * seller.
 */
export function SellersNearYou({ pincode }: { pincode: string | null }) {
  const c = useColors();
  const { data, error, refetch } = useSellersNearby(pincode);

  if (error && !data) {
    return (
      <View style={styles.section}>
        <SectionTitle title="Sellers near you" />
        <Text style={[textStyles.body, styles.under, { color: c.muted }]} accessibilityRole="alert">
          {error.message}
        </Text>
        <View style={styles.retry}>
          <TextLink label="Try again" variant="strong" onPress={() => void refetch()} />
        </View>
      </View>
    );
  }
  if (!data || data.items.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle title="Sellers near you" />
      <View style={styles.rows}>
        {data.items.map(({ id, businessName, productCount }) => (
          <DisclosureRow
            key={id}
            title={businessName}
            subtitle={`${productCount} ${productCount === 1 ? 'product' : 'products'}`}
            size="medium"
            onPress={() => router.push(`/shop/${id}`)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 48 },
  under: { marginTop: 4 },
  retry: { alignItems: 'flex-start' },
  rows: { marginTop: 12, gap: 12 },
});
