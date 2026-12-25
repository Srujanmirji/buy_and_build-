import { useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { chipCategory } from '@/features/catalogue/categoryList';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { shopRows } from '@/features/marketplace/productWords';
import { ShopAsk, ShopError } from '@/features/marketplace/ShopFaces';
import { NothingListed, ShopHeader } from '@/features/marketplace/ShopHeader';
import { ShopProductRow, type ShopProduct } from '@/features/marketplace/ShopProducts';
import { shopNotice } from '@/features/marketplace/shopState';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useSellerShop, useShopState } from '@/features/marketplace/useMarketplace';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import type { SectionTone } from '@/features/ui/tone';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 40;

/**
 * One seller's shop: everything they sell that reaches the buyer's pincode,
 * with price ranges, filtered by category. Enquire on a card asks about that
 * product; the button at the top asks the shop as a whole.
 */
export default function SellerShop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pincode } = useLocation();
  const [isPickingPincode, setPickingPincode] = useState(false);
  // The whole shop, so its name and counts stay put while a category loads.
  const { state, retry } = useShopState(id, pincode);
  const pincodeSheet = <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />;
  const pickPincode = () => setPickingPincode(true);

  if (pincode === null) {
    return (
      <StatePage>
        <ShopAsk
          title="Which pincode is this for?"
          message="Sellers choose the areas they serve. Set your pincode to see what this seller has for you."
          action={{ label: 'Set pincode', icon: 'pin', onPress: pickPincode }}
        />
        {pincodeSheet}
      </StatePage>
    );
  }

  if (state.kind === 'loading' || state.kind === 'no-pincode') {
    return (
      <StatePage>
        <ScreenHeader leading="back" />
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading this seller" variant="full" count={2} />
        </View>
      </StatePage>
    );
  }

  if (state.kind === 'error') {
    return (
      <StatePage tone="materials">
        <ShopError error={state.error} onRetry={retry} />
      </StatePage>
    );
  }

  if (state.kind === 'not-here' || state.kind === 'no-such-shop') {
    const action =
      state.kind === 'not-here'
        ? { label: 'Change pincode', onPress: pickPincode }
        : { label: 'See all materials', onPress: () => router.dismissTo('/materials') };
    return (
      <StatePage>
        <ShopAsk {...shopNotice(state.kind, pincode)} action={action} />
        {pincodeSheet}
      </StatePage>
    );
  }

  return (
    <>
      <Shop seller={state.seller} total={state.total} pincode={pincode} onChangePincode={pickPincode} />
      {pincodeSheet}
    </>
  );
}

interface ShopProps {
  seller: SellerStorePage['seller'];
  total: number;
  pincode: string;
  onChangePincode: () => void;
}

function Shop({ seller, total, pincode, onChangePincode }: ShopProps) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const [category, setCategory] = useState<string | null>(null);
  const enquiry = useEnquirySheet(`/shop/${seller.id}`);
  const shelf = useSellerShop(seller.id, pincode, category);
  const rows = shopRows(shelf.data?.pages.flatMap((page) => page.items) ?? []);
  const who = { id: seller.id, businessName: seller.businessName };
  const enquireAbout = ({ skuCode, name, unit }: ShopProduct) =>
    enquiry.enquire({ seller: who, product: { skuCode, name, unit } });

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const footer = () => {
    if (shelf.isFetchingNextPage) {
      return <ActivityIndicator color={c.muted} style={styles.more} accessibilityLabel="Loading more products" />;
    }
    if (shelf.isFetchNextPageError) return <RefreshError message={shelf.error.message} onRetry={loadMore} />;
    return (
      <>
        {/* Reaching the end during a refresh asks for nothing and does not ask again, so there is always a button too. */}
        {shelf.hasNextPage ? (
          <View style={styles.more}>
            <Button label="Show more" variant="secondary" onPress={loadMore} />
          </View>
        ) : null}
        {rows.length > 0 ? (
          <Text style={[textStyles.note, styles.ranges, { color: c.muted }]}>
            Prices show the range from sellers near you.
          </Text>
        ) : null}
      </>
    );
  };

  const empty = () => {
    if (total === 0) return <NothingListed pincode={pincode} onChangePincode={onChangePincode} />;
    if (shelf.isPending) return <LoadingSkeleton label="Loading products" variant="full" count={2} />;
    return (
      <View style={styles.bleed}>
        {shelf.error ? (
          <LoadProblem error={shelf.error} title="Couldn’t load these products" onRetry={() => void shelf.refetch()} />
        ) : (
          <ScreenState
            kind="empty"
            tone="materials"
            title="Nothing here yet"
            message="This seller has nothing in this category for your pincode."
            action={{ label: 'Show everything', onPress: () => setCategory(null) }}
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
        ListHeaderComponent={
          <>
            <ShopHeader
              name={seller.businessName}
              total={total}
              pincode={pincode}
              onEnquire={() => enquiry.enquire({ seller: who })}
            />
            {seller.categories.length > 1 ? (
              <CategoryChips categories={seller.categories} selected={category} onSelect={setCategory} />
            ) : null}
            {shelf.isRefetchError && rows.length > 0 ? (
              <RefreshError message={shelf.error.message} onRetry={() => void shelf.refetch()} />
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          <>
            {footer()}
            <View style={styles.report}>
              <TextLink
                label="Report this shop"
                variant="low"
                role="link"
                accessibilityHint={OPENS_IN_BROWSER}
                onPress={() => openSitePage('/support')}
              />
            </View>
          </>
        }
        renderItem={({ item, index }) => (
          <View style={index > 0 ? styles.nextRow : styles.firstRow}>
            <ShopProductRow row={item} onEnquire={enquireAbout} />
          </View>
        )}
      />
      <StatusBarCover tone="materials" />
      <EnquireSheet {...enquiry.sheet} />
    </>
  );
}

interface CategoryChipsProps {
  categories: SellerStorePage['seller']['categories'];
  selected: string | null;
  onSelect: (slug: string | null) => void;
}

function CategoryChips({ categories, selected, onSelect }: CategoryChipsProps) {
  return (
    <View style={styles.chips} role="group" accessibilityLabel="Category">
      <Chip label="All" isSelected={selected === null} onPress={() => onSelect(null)} />
      {categories.map((each) => {
        const { slug, name } = chipCategory(each);
        return (
          <Chip
            key={slug}
            label={each.productCount ? `${name} (${each.productCount})` : name}
            isSelected={selected === slug}
            onPress={() => onSelect(slug)}
          />
        );
      })}
    </View>
  );
}

function StatePage({ children, tone }: { children: ReactNode; tone?: SectionTone }) {
  const { isScrolled, scrolling } = useScrolled();
  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.fill}
      >
        <Stack.Screen options={{ headerShown: false }} />
        {children}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone={tone} />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
  page: { flexGrow: 1, paddingHorizontal: pageEdge },
  bleed: { marginHorizontal: -pageEdge },
  chips: { marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  firstRow: { marginTop: 16 },
  nextRow: { marginTop: 12 },
  more: { marginTop: 24 },
  ranges: { marginTop: 16 },
  report: { marginTop: 16, alignSelf: 'center' },
});
