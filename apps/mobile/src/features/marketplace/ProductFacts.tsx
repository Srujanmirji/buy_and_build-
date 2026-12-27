import { StyleSheet, Text, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { unbroken } from './productWords';

/** 1800 basis points is 18%. Whole percents, because every slab is one. */
const gstPercent = (basisPoints: number) => `${basisPoints / 100}%`;

/** Its key features, then whose it is, the admin's own facts in the order they set, tax, and the longer words. */
export function ProductFacts({ product, title }: { product: Sku; title: string }) {
  const c = useColors();
  const own = [
    ...(product.hsnCode ? [{ label: 'HSN code', value: product.hsnCode }] : []),
    { label: 'GST', value: gstPercent(product.gstRateBp) },
    { label: 'Product code', value: product.skuCode },
    ...(product.isQrVerified ? [{ label: 'Batch', value: 'Checked by QR code' }] : []),
  ];
  const brand = { label: 'Brand', value: product.brandName };
  const labels = [brand, ...own].map(({ label }) => label.toLowerCase());
  // A spec that repeats one of ours would be the same row twice, under one key.
  const specs = (product.specs ?? []).filter(
    ({ label }, index, all) =>
      !labels.includes(label.toLowerCase()) && all.findIndex((each) => each.label === label) === index,
  );
  const features = product.features ?? [];
  const description = (product.description ?? '').trim();

  return (
    <>
      {features.length > 0 ? (
        <OverlapCard>
          <SectionTitle title="Key features" variant="heading" />
          <View style={styles.features}>
            {features.map((feature) => (
              <View key={feature} style={styles.feature}>
                <Icon name="check" size={18} color={c.good} />
                <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{feature}</Text>
              </View>
            ))}
          </View>
        </OverlapCard>
      ) : null}
      <OverlapCard>
        <SectionTitle title={title} variant="heading" />
        <View style={styles.facts}>
          <FactRows facts={[brand, ...specs.map((spec) => ({ ...spec, value: unbroken(spec.value) })), ...own]} />
          {description ? <Text style={[textStyles.body, { color: c.muted }]}>{description}</Text> : null}
        </View>
      </OverlapCard>
    </>
  );
}

const styles = StyleSheet.create({
  features: { marginTop: 10, gap: 10 },
  feature: { flexDirection: 'row', gap: 10 },
  words: { flex: 1 },
  facts: { marginTop: 6, gap: 8 },
});
