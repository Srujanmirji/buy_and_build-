import { StyleSheet, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { FactRows } from '@/features/ui/FactRows';
import { SectionTitle } from '@/features/ui/SectionTitle';

/** 1800 basis points is 18%. Whole percents, because every slab is one. */
const gstPercent = (basisPoints: number) => `${basisPoints / 100}%`;

/** The admin's own list in the order they set it, then tax, then what the design does not draw. */
export function ProductFacts({ product, title }: { product: Sku; title: string }) {
  const own = [
    ...(product.hsnCode ? [{ label: 'HSN code', value: product.hsnCode }] : []),
    { label: 'GST', value: gstPercent(product.gstRateBp) },
    { label: 'Brand', value: product.brandName },
    { label: 'Product code', value: product.skuCode },
    ...(product.isQrVerified ? [{ label: 'Verified', value: 'QR-verified batch' }] : []),
  ];
  const labels = own.map(({ label }) => label.toLowerCase());
  // A spec that repeats one of ours would be the same row twice, under one key.
  const specs = (product.specs ?? []).filter(
    ({ label }, index, all) =>
      !labels.includes(label.toLowerCase()) && all.findIndex((each) => each.label === label) === index,
  );

  return (
    <View style={styles.section}>
      <SectionTitle title={title} />
      <View style={styles.under}>
        <FactRows facts={[...specs, ...own]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 52 },
  under: { marginTop: 20 },
});
