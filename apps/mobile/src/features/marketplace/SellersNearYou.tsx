import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useNearbySellers } from './useMarketplace';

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
  const { state, retry } = useNearbySellers(pincode);

  if (state.kind === 'error') {
    return (
      <View style={styles.section}>
        <SectionTitle title="Sellers near you" />
        <Text style={[textStyles.body, styles.under, { color: c.muted }]} accessibilityRole="alert">
          {state.error.message}
        </Text>
        <View style={styles.retry}>
          <TextLink label="Try again" variant="strong" onPress={retry} />
        </View>
      </View>
    );
  }
  if (state.kind !== 'ready') return null;

  return (
    <View style={styles.section}>
      <SectionTitle title="Sellers near you" />
      <View style={styles.rows}>
        {state.cards.map(({ id, name, countLabel, categories }) => (
          <DisclosureRow
            key={id}
            title={name}
            subtitle={[...categories.map((category) => category.name), countLabel].join(', ')}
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
