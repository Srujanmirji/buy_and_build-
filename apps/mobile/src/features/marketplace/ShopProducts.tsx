import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { MATERIALS_ORDERING } from './materialsOrdering';
import { ProductRow, ProductTile, type ProductTileProps } from './ProductTile';
import { priceWords } from './productWords';
import { useListButton } from './useMaterialList';

export type ShopProduct = SellerStorePage['items'][number];

function cardOf(product: ShopProduct): ProductTileProps {
  const { skuCode, name, category, imageUrl, inStock, priceRange, unit } = product;
  return {
    category,
    imageUrl,
    name,
    detail: inStock ? undefined : 'Out of stock now',
    ...priceWords(priceRange, unit),
    onPress: () => router.push(`/material/${skuCode}`),
  };
}

interface ShopProductRowProps {
  row: readonly ShopProduct[];
  /** The first product takes the whole width. */
  isWide: boolean;
  /** Products added from here start with this shop ticked. */
  sellerId: string;
}

/** One row of the shop: a wide card, or two tiles. */
export function ShopProductRow({ row, isWide, sellerId }: ShopProductRowProps) {
  const listButton = useListButton();
  const card = (product: ShopProduct): ProductTileProps => ({
    ...cardOf(product),
    action: MATERIALS_ORDERING ? undefined : listButton(product.skuCode, product.name, sellerId),
  });
  if (isWide) return row.map((product) => <ProductRow key={product.skuCode} {...card(product)} />);
  return (
    <View style={styles.pair}>
      {row.map((product) => (
        <ProductTile key={product.skuCode} {...card(product)} />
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
