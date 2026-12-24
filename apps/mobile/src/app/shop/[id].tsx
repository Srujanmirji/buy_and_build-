import { useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { chipCategory } from '@/features/catalogue/categoryList';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { priceWords, shopRows, type ShopRow } from '@/features/marketplace/productWords';
import { shopNotice } from '@/features/marketplace/shopState';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useSellerShop, useShopState } from '@/features/marketplace/useMarketplace';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ProductTile } from '@/features/ui/ProductTile';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 40;
/** The design's landscape photo; the last of its three shapes is square. */
const WIDE_RATIO = 264 / 372;

type ShopProduct = SellerStorePage['items'][number];

/**
 * One seller's shop: everything they sell that reaches the buyer's pincode,
 * with price ranges, filtered by category. Enquire here is with the shop as a
 * whole; one product is asked about on its own page.
 */
export default function SellerShop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pincode } = useLocation();
  const [isPickingPincode, setPickingPincode] = useState(false);
  // The whole shop, so its name and counts stay put while a category loads.
  const { state, retry } = useShopState(id, pincode);
  const pincodeSheet = <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />;

  if (pincode === null) {
    return (
      <StatePage>
        <ScreenState
          kind="empty"
          title="Which pincode is this for?"
          message="Sellers choose the areas they serve. Set your pincode to see what this seller has for you."
          action={{ label: 'Set your pincode', onPress: () => setPickingPincode(true) }}
        />
        {pincodeSheet}
      </StatePage>
    );
  }

  if (state.kind === 'loading' || state.kind === 'no-pincode') {
    return (
      <StatePage>
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading this seller" variant="full" count={2} />
        </View>
      </StatePage>
    );
  }

  if (state.kind === 'error') {
    return (
      <StatePage>
        <LoadProblem error={state.error} title="Couldn’t load this seller" onRetry={retry} />
      </StatePage>
    );
  }

  if (state.kind === 'not-here' || state.kind === 'no-such-shop') {
    const action =
      state.kind === 'not-here'
        ? { label: 'Change pincode', onPress: () => setPickingPincode(true) }
        : { label: 'See all materials', onPress: () => router.dismissTo('/materials') };
    return (
      <StatePage>
        <ScreenState kind="empty" {...shopNotice(state.kind, pincode)} action={action} />
        {pincodeSheet}
      </StatePage>
    );
  }

  return <Shop seller={state.seller} total={state.total} pincode={pincode} />;
}

interface ShopProps {
  seller: SellerStorePage['seller'];
  total: number;
  pincode: string;
}

function Shop({ seller, total, pincode }: ShopProps) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const [category, setCategory] = useState<string | null>(null);
  const enquiry = useEnquirySheet(`/shop/${seller.id}`);
  const shelf = useSellerShop(seller.id, pincode, category);
  const rows = shopRows(shelf.data?.pages.flatMap((page) => page.items) ?? []);

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const footer = () => {
    if (shelf.isFetchingNextPage) {
      return <ActivityIndicator color={c.muted} style={styles.more} accessibilityLabel="Loading more products" />;
    }
    if (shelf.isFetchNextPageError) return <RefreshError message={shelf.error.message} onRetry={loadMore} />;
    // Reaching the end during a refresh asks for nothing and does not ask again, so there is always a button too.
    return shelf.hasNextPage ? (
      <View style={styles.more}>
        <Button label="Show more" variant="secondary" onPress={loadMore} />
      </View>
    ) : null;
  };

  const empty = () => {
    if (shelf.isPending) return <LoadingSkeleton label="Loading products" variant="full" count={2} />;
    return (
      <View style={styles.bleed}>
        {shelf.error ? (
          <LoadProblem error={shelf.error} title="Couldn’t load these products" onRetry={() => void shelf.refetch()} />
        ) : (
          <ScreenState
            kind="empty"
            title="Nothing here yet"
            message={
              category
                ? 'This seller has nothing in this category for your pincode.'
                : 'This seller has nothing listed for your pincode yet.'
            }
            action={category ? { label: 'Show everything', onPress: () => setCategory(null) } : undefined}
          />
        )}
      </View>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={rows}
        keyExtractor={(row) => `${row.kind}-${row.items[0]?.skuCode}`}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        onEndReached={() => {
          if (shelf.hasNextPage && !shelf.isFetchingNextPage && !shelf.isFetchNextPageError) loadMore();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={shelf.isRefetching && !shelf.isFetchingNextPage}
            onRefresh={() => void shelf.refetch()}
          />
        }
        ListHeaderComponentStyle={styles.header}
        ListHeaderComponent={
          <>
            <View style={styles.bleed}>
              <ScreenHeader leading="back" title={seller.businessName} titleSize="display" />
            </View>
            <Text style={[textStyles.body, styles.about, { color: c.ink }]}>
              {`${total} ${total === 1 ? 'product' : 'products'} for ${pincode}\nPrices show the range from sellers near you`}
            </Text>
            <View style={styles.enquire}>
              <Button
                label="Enquire with this shop"
                onPress={() => enquiry.enquire({ seller: { id: seller.id, businessName: seller.businessName } })}
              />
            </View>
            {seller.categories.length > 1 ? (
              <View style={styles.chips} role="group" accessibilityLabel="Category">
                <Chip label="All" isSelected={category === null} onPress={() => setCategory(null)} />
                {seller.categories.map((each) => {
                  const { slug, name } = chipCategory(each);
                  return (
                    <Chip
                      key={slug}
                      label={each.productCount ? `${name} · ${each.productCount}` : name}
                      isSelected={category === slug}
                      onPress={() => setCategory(slug)}
                    />
                  );
                })}
              </View>
            ) : null}
            {shelf.isRefetchError && rows.length > 0 ? (
              <RefreshError message={shelf.error.message} onRetry={() => void shelf.refetch()} />
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        renderItem={({ item, index }) => (
          <View style={index > 0 && styles.nextRow}>
            <ProductRow row={item} />
          </View>
        )}
      />
      <StatusBarCover />
      <EnquireSheet {...enquiry.sheet} />
    </>
  );
}

function ProductRow({ row }: { row: ShopRow<ShopProduct> }) {
  const isPair = row.kind === 'pair';
  return (
    <View style={isPair && styles.pair}>
      {row.items.map((product) => {
        const { price, caption } = priceWords(product.priceRange, product.unit);
        return (
          <ProductTile
            key={product.skuCode}
            layout={isPair ? 'tile' : 'wide'}
            wideRatio={row.kind === 'square' ? 1 : WIDE_RATIO}
            photo={imageUri(product.imageUrl, ASSET_BASE_URL)}
            name={product.name}
            price={price}
            caption={product.inStock ? caption : ['Out of stock now', caption].filter(Boolean).join(' · ')}
            onPress={() => router.push(`/material/${product.skuCode}`)}
          />
        );
      })}
      {/* Keeps one product at the end of a shop to its half. */}
      {isPair && row.items.length === 1 ? <View style={styles.half} /> : null}
    </View>
  );
}

function StatePage({ children }: { children: ReactNode }) {
  return (
    <>
      <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.fill}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader leading="back" />
        {children}
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
  page: { flexGrow: 1, paddingHorizontal: pageEdge },
  bleed: { marginHorizontal: -pageEdge },
  header: { marginBottom: 20 },
  about: { marginTop: 8 },
  enquire: { marginTop: 24 },
  chips: { marginTop: 44, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  nextRow: { marginTop: 40 },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  more: { marginTop: 24 },
});
