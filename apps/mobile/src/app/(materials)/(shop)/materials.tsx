import { useMemo, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SectionSwitch } from '@/features/navigation/SectionSwitch';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useCart } from '@/features/cart/cartStore';
import { groupByProduct, mergeOptions, type GroupedProduct } from '@/features/catalogue/grouping';
import { useCategories, useShelf } from '@/features/catalogue/useCatalogue';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet, type EnquireTarget } from '@/features/marketplace/EnquireSheet';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { SellersNearYou } from '@/features/marketplace/SellersNearYou';
import { ShopProductRow } from '@/features/marketplace/ShopProductRow';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { formatINR } from '@buybuild/utils/formatters';
import { colors, fonts, minTouch, radius } from '@/lib/theme';

/**
 * One product, and how many sellers can deliver it here.
 *
 * Grouped before it gets here, so a product two sellers stock is one row
 * quoting the cheaper — not two near-identical rows under one list key. The
 * product page is where the buyer picks the seller.
 *
 * No star rating. Nothing in the API can write one, so every rating in the
 * catalogue is seed data — "4.9★ from 412" on a platform with four orders.
 * It comes back when a customer can actually leave one.
 */
function ProductRow({ group }: { group: GroupedProduct }) {
  // With the cart on, our own price is an offer to buy like any seller's.
  const { product, offers, offerCount: sellerCount, fromPricePaise, isUnavailable } = group;
  const uri = imageUri(product.imageUrl, ASSET_BASE_URL);
  // With one seller the row can speak for that offer; with several it speaks
  // for the product, and the page lists the sellers.
  const only = sellerCount === 1 ? offers[0] : undefined;

  return (
    <Pressable
      style={({ pressed }) => [styles.row, isUnavailable && styles.rowOut, pressed && styles.rowPressed]}
      onPress={() => router.push(`/material/${product.skuCode}`)}
      accessibilityRole="button"
    >
      {uri ? (
        <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]} />
      )}

      <View style={styles.rowBody}>
        <Text style={styles.brand}>{product.brandName}</Text>
        <Text style={styles.name}>{product.name}</Text>
        <Text style={styles.spec} numberOfLines={2}>
          {product.specification}
        </Text>

        <View style={styles.priceRow}>
          {/* No seller means no price to show — inventing one would be a
              promise nobody can keep. */}
          <Text style={styles.price}>
            {fromPricePaise === null
              ? 'Price on request'
              : `${sellerCount > 1 ? 'from ' : ''}${formatINR(fromPricePaise)}`}
          </Text>
          {fromPricePaise !== null && <Text style={styles.unit}>per {product.unit} + GST</Text>}
          {/* Only a genuine saving, and only when one seller's MRP is the one shown. */}
          {only?.pricePaise != null && only.mrpPaise != null && only.mrpPaise > only.pricePaise && (
            <Text style={styles.mrp}>{formatINR(only.mrpPaise)}</Text>
          )}
        </View>

        <Text style={styles.muted}>
          {sellerCount === 0
            ? 'No seller here yet — ask us for a quote'
            : isUnavailable
              ? 'Out of stock'
              : sellerCount > 1
                ? `${sellerCount} sellers · compare on the next screen`
                : only?.deliveryTime ?? 'In stock'}
          {only && (only.minOrderQty ?? 1) > 1 ? ` · minimum ${only.minOrderQty} ${product.unit}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Which pincode this shelf is for.
 *
 * Not decoration: sellers register the areas they deliver to, so the answer
 * here decides what can be bought at all. Shown rather than hidden in a
 * setting, because a buyer looking at a short list deserves to see why.
 */
function DeliverTo() {
  const { pincode, isFromAccount, setPincode } = useLocation();
  const [draft, setDraft] = useState(pincode ?? '');

  const isReady = /^[1-9][0-9]{5}$/.test(draft);

  return (
    <View style={styles.deliverTo}>
      <View style={styles.deliverRow}>
        <Text style={styles.label}>{MATERIALS_ORDERING ? 'Delivering to' : 'Your pincode'}</Text>
        <TextInput
          style={styles.pincodeInput}
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, '').slice(0, 6))}
          onBlur={() => isReady && setPincode(draft)}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          accessibilityLabel={MATERIALS_ORDERING ? 'Delivery pincode' : 'Your pincode'}
        />
        <Pressable
          onPress={() => setPincode(isReady ? draft : null)}
          disabled={!isReady && pincode === null}
          accessibilityRole="button"
        >
          <Text style={styles.sessionAction}>{isReady ? 'Show' : 'Clear'}</Text>
        </Pressable>
      </View>

      <Text style={styles.muted}>
        {pincode === null
          ? MATERIALS_ORDERING
            ? 'Without a pincode you only see what we stock ourselves.'
            : 'Enter your site’s pincode to see the sellers who serve it.'
          : isFromAccount
            ? MATERIALS_ORDERING
              ? 'From your account. Change it here to order somewhere else.'
              : 'From your account. Change it here for a site somewhere else.'
            : `Sellers who serve ${pincode}.`}
      </Text>
    </View>
  );
}

/**
 * Words to look for. Searched on the server when the keyboard's search key is
 * pressed, not on each letter.
 */
function SearchBox({ q, onSearch }: { q: string; onSearch: (words: string) => void }) {
  const [words, setWords] = useState(q);

  return (
    <View style={styles.search}>
      <Icon name="search" size={18} color={colors.muted} />
      <TextInput
        style={styles.searchInput}
        value={words}
        onChangeText={setWords}
        onSubmitEditing={() => onSearch(words.trim())}
        placeholder="Product, brand or code"
        placeholderTextColor={colors.placeholder}
        accessibilityLabel="Search materials"
        maxLength={120}
        returnKeyType="search"
        autoCorrect={false}
      />
      {words ? (
        <Pressable
          onPress={() => {
            setWords('');
            onSearch('');
          }}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          style={styles.clearSearch}
        >
          <Icon name="close" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The materials catalogue, a page at a time.
 *
 * Categories are chips, not headings: the server sends priced products first,
 * then the rest, so a heading would keep growing above the reader as pages arrive. The
 * search and the category are in the route, like every other list's filters.
 */
export default function Materials() {
  const { count } = useCart();
  const { pincode } = useLocation();
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const q = params.q ?? '';
  const category = params.category || null;
  const shelf = useShelf({ q, category });
  const categories = useCategories();
  const [enquiry, setEnquiry] = useState<EnquireTarget | null>(null);

  // The sizes of one product are one card, as on the website.
  const cards = useMemo(() => mergeOptions(groupByProduct(shelf.data ?? [])), [shelf.data]);

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const empty = () => {
    if (shelf.isPending) return <LoadingSkeleton label="Loading materials" variant="row" count={4} />;
    if (shelf.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load materials"
          message={shelf.error.message}
          action={{ label: 'Try again', onPress: () => void shelf.refetch() }}
        />
      );
    }
    return q || category ? (
      <ScreenState
        kind="empty"
        title="Nothing matches"
        message="Try fewer words, or another category."
        action={{ label: 'Show everything', onPress: () => router.setParams({ q: '', category: '' }) }}
      />
    ) : (
      <ScreenState
        kind="empty"
        title="Nothing here yet"
        message="No materials are listed yet. Pull down to check again."
      />
    );
  };

  const footer = () => {
    if (shelf.isFetchingNextPage) {
      return <ActivityIndicator style={styles.more} accessibilityLabel="Loading more materials" />;
    }
    if (shelf.isFetchNextPageError) {
      return <RefreshError message={shelf.error.message} onRetry={() => loadMore()} />;
    }
    // A page can be all sizes of a card already shown. The list then grows by
    // nothing and never asks again by itself, so there is always a button too.
    return shelf.hasNextPage ? (
      <Button label="Show more" variant="secondary" onPress={() => loadMore()} />
    ) : null;
  };

  return (
    <>
    <FlatList
      data={cards}
      // One row per product, however many sellers it has.
      keyExtractor={(card) => card.group.id}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      onRefresh={() => void shelf.refetch()}
      refreshing={shelf.isRefetching && !shelf.isFetchingNextPage}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (shelf.hasNextPage && !shelf.isFetchingNextPage && !shelf.isFetchNextPageError) loadMore();
      }}
      ListHeaderComponent={
        <View style={styles.header}>
          <Stack.Screen options={{ headerShown: true, title: 'Materials' }} />
          <SectionSwitch current="materials" />
          <View style={styles.titleRow}>
            {/* Nothing in the cart, nothing to say about it; and no cart while
                materials take enquiries instead of orders. */}
            {MATERIALS_ORDERING && count > 0 && (
              <Pressable
                style={styles.cartButton}
                onPress={() => router.push('/cart')}
                accessibilityRole="button"
              >
                <Text style={styles.cartButtonText}>
                  Cart · {count} {count === 1 ? 'item' : 'items'}
                </Text>
              </Pressable>
            )}
          </View>
          <DeliverTo />
          {MATERIALS_ORDERING ? null : (
            <SellersNearYou pincode={pincode} onEnquire={(seller) => setEnquiry({ seller })} />
          )}

          {/* Keyed by the search, so clearing it from the empty state empties the box. */}
          <SearchBox key={q} q={q} onSearch={(words) => router.setParams({ q: words })} />
          {categories.data ? (
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              <Chip label="All" isSelected={category === null} onPress={() => router.setParams({ category: '' })} />
              {categories.data.map((each) => (
                <Chip
                  key={each.slug}
                  label={each.name}
                  isSelected={category === each.slug}
                  onPress={() => router.setParams({ category: each.slug })}
                />
              ))}
            </ScrollView>
          ) : null}
          {shelf.isRefetchError && cards.length > 0 ? (
            <RefreshError message={shelf.error.message} onRetry={() => void shelf.refetch()} />
          ) : null}
        </View>
      }
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      renderItem={({ item: card }) => {
        const item = card.group;
        return MATERIALS_ORDERING ? (
          <ProductRow group={item} />
        ) : (
          // Ranges and Enquire now instead of a price and Add to cart: one
          // seller's exact price is theirs to quote on the phone.
          <ShopProductRow
            name={card.name}
            brandName={item.product.brandName}
            unit={item.product.unit}
            imageUrl={item.product.imageUrl}
            priceRange={card.priceRange}
            moreOptions={card.moreOptions}
            note={
              item.offerCount === 0
                ? 'No seller near you yet'
                : item.sellerCount === 0
                  ? item.isUnavailable
                    ? 'Out of stock'
                    : undefined
                  : item.isUnavailable
                    ? 'Out of stock near you'
                    : `${item.sellerCount} ${item.sellerCount === 1 ? 'seller' : 'sellers'} near you`
            }
            hasSeller={item.sellerCount > 0}
            isDimmed={item.isUnavailable}
            onOpen={() => router.push(`/material/${item.product.skuCode}`)}
            onEnquire={() =>
              setEnquiry({
                product: { skuCode: item.product.skuCode, name: item.product.name, unit: item.product.unit },
              })
            }
          />
        );
      }}
    />
    <EnquireSheet target={enquiry} onClose={() => setEnquiry(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 10 },
  header: { gap: 12, marginBottom: 4 },
  titleRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  cartButton: { backgroundColor: colors.action, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 8 },
  cartButtonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: minTouch,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceDim,
  },
  searchInput: { flex: 1, minHeight: minTouch, fontSize: 15, fontFamily: fonts.regular, color: colors.ink },
  clearSearch: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center', marginRight: -14 },
  chips: { gap: 8 },
  more: { marginVertical: 16 },
  deliverTo: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  deliverRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  pincodeInput: {
    flex: 1,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15, fontFamily: fonts.regular,
    letterSpacing: 2,
    color: colors.ink,
  },
  sessionAction: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.control,
    padding: 12,
  },
  rowOut: { opacity: 0.55 },
  rowPressed: { backgroundColor: colors.surfaceDim },
  rowBody: { flex: 1, gap: 2 },
  thumb: { width: 56, height: 56, borderRadius: radius.control, backgroundColor: colors.surfaceDim },
  thumbEmpty: { borderColor: colors.border, borderWidth: 1 },
  brand: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  name: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  spec: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  price: { fontSize: 17, fontFamily: fonts.bold, color: colors.ink },
  unit: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted },
  mrp: { fontSize: 11, fontFamily: fonts.regular, color: colors.placeholder, textDecorationLine: 'line-through' },
  muted: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted },
});
