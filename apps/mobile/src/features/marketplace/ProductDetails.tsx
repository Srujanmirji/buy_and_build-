import { StyleSheet, Text, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { FactRows } from '@/features/ui/FactRows';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ProductDetailsProps {
  product: Sku;
  /** False when the specification is already the pack named under the price. */
  hasSpecification: boolean;
}

/** What the design does not draw: key features, the longer words, and whose product it is. */
export function ProductDetails({ product, hasSpecification }: ProductDetailsProps) {
  const c = useColors();
  const features = product.features ?? [];
  const words = [hasSpecification ? product.specification : '', product.description ?? ''].filter((each) => each.trim());

  return (
    <>
      {features.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle title="Key features" />
          <View style={styles.under}>
            {features.map((feature) => (
              <Text key={feature} style={[textStyles.body, { color: c.inkSoft }]}>
                {feature}
              </Text>
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.section}>
        <SectionTitle title="Details" />
        <View style={styles.under}>
          {words.map((each) => (
            <Text key={each} style={[textStyles.body, { color: c.inkSoft }]}>
              {each}
            </Text>
          ))}
          <FactRows
            facts={[
              { label: 'Brand', value: product.brandName },
              { label: 'Product code', value: product.skuCode },
              ...(product.isQrVerified ? [{ label: 'Verified', value: 'QR-verified batch' }] : []),
            ]}
          />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 52 },
  under: { marginTop: 20, gap: 12 },
});
