import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet, type EnquireTarget } from '@/features/marketplace/EnquireSheet';
import { ShopProductRow } from '@/features/marketplace/ShopProductRow';
import { useSellerShop } from '@/features/marketplace/useMarketplace';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';

const PAGE_END = 40;

/**
 * One seller's shop: everything they sell that reaches the buyer's pincode,
 * as rows with price ranges, filtered by category. Enquire with the shop as
 * a whole, or about one product. The website's /materials/sellers/:id.
 */
export default function SellerShop() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pincode } = useLocation();
  const [category, setCategory] = useState<string | null>(null);
  const [enquiry, setEnquiry] = useState<EnquireTarget | null>(null);
  const shop = useSellerShop(id, pincode, category);

  const first = shop.data?.pages[0];
  const seller = first?.seller;
  const items = shop.data?.pages.flatMap((page) => page.items) ?? [];

  if (pincode === null) {
    return (
      <ScrollView contentContainerStyle={styles.fill}>
        <Stack.Screen options={{ headerShown: true, title: 'Seller' }} />
        <ScreenState
          kind="empty"
          title="Which pincode is this for?"
          message="Sellers choose the areas they serve. Set your pincode on the Materials home to see what this seller has for you."
          action={{ label: 'Set pincode', onPress: () => router.dismissTo('/materials') }}
        />
      </ScrollView>
    );
  }

  if (shop.isPending) {
    return (
      <View style={styles.page}>
        <Stack.Screen options={{ headerShown: true, title: 'Seller' }} />
        <LoadingSkeleton label="Loading this seller" variant="row" count={4} />
      </View>
    );
  }

  if (shop.error || !seller) {
    return (
      <ScrollView contentContainerStyle={styles.fill}>
        <Stack.Screen options={{ headerShown: true, title: 'Seller' }} />
        <ScreenState
          kind="error"
          title="Couldn’t load this seller"
          message={shop.error?.message ?? 'This seller doesn’t serve your pincode.'}
          action={{ label: 'Try again', onPress: () => void shop.refetch() }}
        />
      </ScrollView>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: seller.businessName }} />
      <FlatList
        data={items}
        keyExtractor={(product) => product.skuCode}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        onEndReached={() =>
          shop.hasNextPage && !shop.isFetchingNextPage && void shop.fetchNextPage()
        }
        onEndReachedThreshold={0.5}
        onRefresh={() => void shop.refetch()}
        refreshing={shop.isRefetching && !shop.isFetchingNextPage}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                {seller.businessName}
              </Text>
              <Text style={[textStyles.footnote, { color: c.muted }]}>
                Verified seller · {first.total} {first.total === 1 ? 'product' : 'products'} for{' '}
                {pincode}
              </Text>
              <Button
                label="Enquire with this shop"
                onPress={() =>
                  setEnquiry({ seller: { id: seller.id, businessName: seller.businessName } })
                }
              />
            </View>
            {seller.categories.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Chip
                  label="All"
                  isSelected={category === null}
                  onPress={() => setCategory(null)}
                />
                {seller.categories.map((each) => (
                  <Chip
                    key={each.slug}
                    label={each.productCount ? `${each.name} · ${each.productCount}` : each.name}
                    isSelected={category === each.slug}
                    onPress={() => setCategory(each.slug)}
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <ScreenState
            kind="empty"
            title="Nothing here yet"
            message={
              category
                ? 'This seller has nothing in this category for your pincode.'
                : 'This seller has nothing listed for your pincode yet.'
            }
            action={
              category ? { label: 'Show everything', onPress: () => setCategory(null) } : undefined
            }
          />
        }
        ListFooterComponent={
          shop.isFetchingNextPage ? <ActivityIndicator color={c.muted} style={styles.more} /> : null
        }
        renderItem={({ item }) => (
          <ShopProductRow
            name={item.name}
            brandName={item.brandName}
            unit={item.unit}
            imageUrl={item.imageUrl}
            priceRange={item.priceRange}
            note={item.inStock ? undefined : 'Out of stock now'}
            isDimmed={!item.inStock}
            onEnquire={() =>
              setEnquiry({
                product: { skuCode: item.skuCode, name: item.name, unit: item.unit },
                seller: { id: seller.id, businessName: seller.businessName },
              })
            }
          />
        )}
      />
      <EnquireSheet target={enquiry} onClose={() => setEnquiry(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  page: { padding: 16, gap: 10 },
  header: { gap: 12, marginBottom: 4 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 8 },
  chips: { gap: 8 },
  more: { marginVertical: 16 },
});
