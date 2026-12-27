import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { MATERIALS_ORDERING } from './materialsOrdering';
import { ProductRow, ProductTile, type ProductTileProps } from './ProductTile';
import { priceWords } from './productWords';

export type ShopProduct = SellerStorePage['items'][number];

function cardOf(product: ShopProduct, onEnquire: (product: ShopProduct) => void): ProductTileProps {
  const { skuCode, name, category, imageUrl, inStock, priceRange, unit } = product;
  return {
    category,
    imageUrl,
    name,
    detail: inStock ? undefined : 'Out of stock now',
    ...priceWords(priceRange, unit),
    onPress: () => router.push(`/material/${skuCode}`),
    action: MATERIALS_ORDERING ? undefined : { label: 'Enquire', onPress: () => onEnquire(product), accessibilityLabel: `Enquire about ${name}` },
  };
}

interface ShopProductRowProps {
  row: readonly ShopProduct[];
  /** The first product takes the whole width. */
  isWide: boolean;
  onEnquire: (product: ShopProduct) => void;
}

/** One row of the shop: a wide card, or two tiles. */
export function ShopProductRow({ row, isWide, onEnquire }: ShopProductRowProps) {
  if (isWide) return row.map((product) => <ProductRow key={product.skuCode} {...cardOf(product, onEnquire)} />);
  return (
    <View style={styles.pair}>
      {row.map((product) => (
        <ProductTile key={product.skuCode} {...cardOf(product, onEnquire)} />
      ))}
      {/* Keeps one product at the end of a shop to its half. */}
      {row.length === 1 ? <View style={styles.half} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 10 },
  // As wide as a tile, whose padding counts.
  half: { flex: 1, padding: 8 },
});
