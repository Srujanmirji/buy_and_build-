import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { chipCategory } from '@/features/catalogue/categoryList';
import { productCount } from '@/features/catalogue/materialFilters';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { shopRows } from '@/features/marketplace/productWords';
import { NothingListed, ShopHeader, ShopTop } from '@/features/marketplace/ShopHeader';
import { ShopProductRow, type ShopProduct } from '@/features/marketplace/ShopProducts';
import { ShopError, ShopPincode } from '@/features/marketplace/ShopStates';
import { shopCategory, shopNotice } from '@/features/marketplace/shopState';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useSellerShop, useShopState } from '@/features/marketplace/useMarketplace';
import { ReportShop } from '@/features/reveals/ReportShop';
import { signInReturn } from '@/features/trades/providerSearch';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, textStyles } from '@/lib/theme';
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
  const pincodeSheet = (
    <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
  );
  const pickPincode = () => setPickingPincode(true);

  if (pincode === null) {
    return (
      <StatePage
        header={
          <ShopTop
            isPinned
            title="Which pincode is this for?"
            note="This shop serves only some areas."
          />
        }
      >
        <ShopPincode />
      </StatePage>
    );
  }

  if (state.kind === 'loading' || state.kind === 'no-pincode') {
    return (
      <StatePage>
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading this shop" variant="row" count={3} />
        </View>
      </StatePage>
    );
  }

  if (state.kind === 'error') {
    return (
      <StatePage>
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
        {/* A box of its own keeps it under the bar, not in the middle of the page. */}
        <View>
          <ScreenState
            kind="empty"
            icon="shop"
            {...shopNotice(state.kind, pincode)}
            action={action}
          />
        </View>
        {pincodeSheet}
      </StatePage>
    );
  }

  return (
    <>
      <Shop
        seller={state.seller}
        total={state.total}
        pincode={pincode}
        onChangePincode={pickPincode}
      />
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
  // In the route, so Back and a link restore it. `setParams` keeps what it is not given, so it is cleared with ''.
  const params = useLocalSearchParams<{ category?: string }>();
  const category = shopCategory(params.category, seller.categories);
  const setCategory = (slug: string | null) => router.setParams({ category: slug ?? '' });
  // Signing in from here comes back to the same category.
  const returnTo = signInReturn(`/shop/${seller.id}`, { category: category ?? '' });
  const enquiry = useEnquirySheet(`/shop/${seller.id}`);
  const shelf = useSellerShop(seller.id, pincode, category);
  const items = shelf.data?.pages.flatMap((page) => page.items) ?? [];
  const counted = shelf.data?.pages[0]?.total;
  const rows = shopRows(items);
  const who = { id: seller.id, businessName: seller.businessName };
  const enquireAbout = ({ skuCode, name, unit, category: group, imageUrl }: ShopProduct) =>
    enquiry.enquire({ seller: who, product: { skuCode, name, unit, category: group, imageUrl } });

  const enquireShop = () => enquiry.enquire({ seller: who });

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const footer = () => {
    if (shelf.isFetchingNextPage) {
      return (
        <ActivityIndicator
          color={c.muted}
          style={styles.more}
          accessibilityLabel="Loading more products"
        />
      );
    }
    if (shelf.isFetchNextPageError)
      return <RefreshError message={shelf.error.message} onRetry={loadMore} />;
    return (
      <>
        {/* Reaching the end during a refresh asks for nothing and does not ask again, so there is always a button too. */}
        {shelf.hasNextPage ? (
          <View style={styles.more}>
            <Button label="Show more" variant="secondary" onPress={loadMore} />
            {counted === undefined ? null : (
              <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
                {items.length} of {productCount(counted)}
              </Text>
            )}
          </View>
        ) : null}
        {rows.length > 0 ? (
          <Text style={[textStyles.note, styles.ranges, { color: c.muted }]}>
            Prices show the range from shops near you.
          </Text>
        ) : null}
      </>
    );
  };

  const empty = () => {
    if (total === 0)
      return (
        <View style={styles.sides}>
          <NothingListed
            sellerId={seller.id}
            pincode={pincode}
            onEnquire={enquireShop}
            onChangePincode={onChangePincode}
          />
        </View>
      );
    if (shelf.isPending) {
      return (
        <View style={[styles.sides, styles.firstRow]}>
          <LoadingSkeleton label="Loading products" variant="row" count={3} />
        </View>
      );
    }
    return (
      <View>
        {shelf.error ? (
          <LoadProblem
            error={shelf.error}
            title="Couldn’t load these products"
            onRetry={() => void shelf.refetch()}
          />
        ) : (
          <ScreenState
            kind="empty"
            title="Nothing here yet"
            message="This shop has nothing in this category for your pincode."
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
        keyExtractor={(row) => row[0]?.skuCode ?? ''}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        onEndReached={() => {
          if (shelf.hasNextPage && !shelf.isFetchingNextPage && !shelf.isFetchNextPageError)
            loadMore();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <PullToRefresh
            onRefresh={() => shelf.refetch()}
          />
        }
        ListHeaderComponent={
          <>
            {/* Pads itself for the sides. A margin on the list instead would cut Back's touch box on Android. */}
            <ShopHeader
              sellerId={seller.id}
              name={seller.businessName}
              total={total}
              pincode={pincode}
              onEnquire={enquireShop}
            />
            {seller.categories.length > 1 ? (
              <CategoryChips
                categories={seller.categories}
                selected={category}
                onSelect={setCategory}
              />
            ) : null}
            {shelf.isRefetchError && rows.length > 0 ? (
              <View style={styles.sides}>
                <RefreshError
                  message={shelf.error.message}
                  onRetry={() => void shelf.refetch()}
                />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          <View style={styles.sides}>
            {footer()}
            <ReportShop
              id={seller.id}
              name={seller.businessName}
              total={total}
              pincode={pincode}
              returnTo={returnTo}
            />
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={[styles.sides, index > 0 ? styles.nextRow : styles.firstRow]}>
            <ShopProductRow row={item} isWide={index === 0} onEnquire={enquireAbout} />
          </View>
        )}
      />
      <StatusBarCover />
      <EnquireSheet {...enquiry.sheet} returnTo={returnTo} />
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
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chips}
      contentContainerStyle={styles.line}
      accessibilityLabel="Category"
    >
      <Chip isOnHeader label="All" isSelected={selected === null} onPress={() => onSelect(null)} />
      {categories.map((each) => {
        const { slug, name } = chipCategory(each);
        return (
          <Chip
            isOnHeader
            key={slug}
            label={each.productCount ? `${name} (${each.productCount.toLocaleString('en-IN')})` : name}
            isSelected={selected === slug}
            onPress={() => onSelect(slug)}
          />
        );
      })}
    </ScrollView>
  );
}

/** A shop that is not shown, or not yet: under a plain bar, since its name is not known. */
function StatePage({ children, header }: { children: ReactNode; header?: ReactNode }) {
  const bottomInset = useBottomInset();
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {header ?? <ScreenHeader leading="back" isPinned title="Shop" />}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.fill, { paddingBottom: PAGE_END + bottomInset }]}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flexGrow: 1 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
  page: { flexGrow: 1 },
  sides: { paddingHorizontal: pageEdge },
  chips: { marginTop: 12 },
  line: { gap: 8, paddingHorizontal: pageEdge },
  firstRow: { marginTop: 12 },
  nextRow: { marginTop: 10 },
  more: { marginTop: 16, gap: 10 },
  centre: { textAlign: 'center' },
  ranges: { marginTop: 16 },
});
