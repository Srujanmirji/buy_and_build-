import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Sku } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { OptionPicker } from './OptionPicker';
import { groundOf } from './ProductHero';
import { packOf, priceWords } from './productWords';

/** The product's price range across sellers, and what it is for. */
export function ProductPrice({ product }: { product: Sku }) {
  const c = useColors();
  const { price, caption } = priceWords(product.priceRange, product.unit, packOf(product.unit, product.specification));
  return (
    <View style={styles.price}>
      <Text style={[textStyles.pageTitle, { color: c.ink }]}>{price}</Text>
      {caption ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{caption}</Text> : null}
    </View>
  );
}

interface ProductCardProps {
  product: Sku;
  /** Left out where nobody can be asked: no button that leads nowhere. */
  onEnquire?: () => void;
}

/** The white card over the foot of the picture: name, price, sizes and grades, and the one main button. */
export function ProductCard({ product, onEnquire }: ProductCardProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
      <OverlapCard lift={groundOf(product.category).lift} padding={18}>
        <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
          {product.name}
        </Text>
        <ProductPrice product={product} />
        {/* Its sizes or grades, each its own page. */}
        <OptionPicker skuCode={product.skuCode} />
        {onEnquire ? (
          <View style={styles.action}>
            <Button label="Enquire with all sellers" onPress={onEnquire} />
            <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
              Sellers get your name and number and call you back
            </Text>
          </View>
        ) : null}
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  price: { marginTop: 4, gap: 4 },
  action: { marginTop: 16, gap: 10 },
  note: { textAlign: 'center' },
});
