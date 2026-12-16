import { useMemo, useState } from 'react';
import { Stack, router } from 'expo-router';
import { SectionSwitch } from '@/features/navigation/SectionSwitch';
import {
  ActivityIndicator,
  Image,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useCart } from '@/features/cart/cartStore';
import { groupByProduct, type GroupedProduct } from '@/features/catalogue/grouping';
import { useCatalogue } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet, type EnquireTarget } from '@/features/marketplace/EnquireSheet';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { SellersNearYou } from '@/features/marketplace/SellersNearYou';
import { ShopProductRow } from '@/features/marketplace/ShopProductRow';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { formatINR } from '@buybuild/utils/formatters';
import { colors, fonts, radius } from '@/lib/theme';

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
      onPress={() => router.push(`/material/${product.id}`)}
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
 * The materials catalogue.
 *
 * Grouped by category rather than filtered by it: with a catalogue this size,
 * headings show everything at once and chips would hide most of it behind a
 * tap. Search and filters when there is enough here to need them — and by
 * then they belong on the server.
 */
export default function Materials() {
  const { count } = useCart();
  const { pincode } = useLocation();
  const { data, error, isPending, refetch, isRefetching } = useCatalogue();
  const [enquiry, setEnquiry] = useState<EnquireTarget | null>(null);

  const sections = useMemo(() => {
    if (!data) return [];

    // Keyed by slug, titled by the name the server sent — so a category the
    // admin adds tomorrow gets a heading without this app being rebuilt.
    const byCategory = new Map<string, { title: string; products: GroupedProduct[] }>();
    for (const group of groupByProduct(data)) {
      const { category, categoryName } = group.product;
      const section = byCategory.get(category) ?? { title: categoryName, products: [] };
      byCategory.set(category, { ...section, products: [...section.products, group] });
    }

    // Available first: an unavailable row at the top of a section reads as if
    // the whole category is.
    return [...byCategory.values()].map((section) => ({
      title: section.title,
      data: [...section.products].sort((a, b) => Number(a.isUnavailable) - Number(b.isUnavailable)),
    }));
  }, [data]);

  return (
    <>
    <SectionList
      sections={sections}
      // Unique now: one row per product, however many sellers it has.
      keyExtractor={(group) => group.id}
      contentContainerStyle={styles.page}
      stickySectionHeadersEnabled={false}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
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

          {isPending && <ActivityIndicator style={styles.spinner} />}

          {error && (
            <View style={styles.error} accessibilityRole="alert">
              <Text style={styles.errorText}>{error.message}</Text>
              <Text style={styles.errorHint}>
                On a real device, localhost is the phone. Set EXPO_PUBLIC_API_BASE_URL to this
                machine&apos;s address on the network.
              </Text>
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        !isPending && !error ? (
          <Text style={styles.muted}>
            No sellers serve this pincode yet. Try another, or check back.
          </Text>
        ) : null
      }
      renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({ item }) =>
        MATERIALS_ORDERING ? (
          <ProductRow group={item} />
        ) : (
          // Ranges and Enquire now instead of a price and Add to cart: one
          // seller's exact price is theirs to quote on the phone.
          <ShopProductRow
            name={item.product.name}
            brandName={item.product.brandName}
            unit={item.product.unit}
            imageUrl={item.product.imageUrl}
            priceRange={item.product.priceRange}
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
            onOpen={() => router.push(`/material/${item.product.id}`)}
            onEnquire={() =>
              setEnquiry({
                product: { skuCode: item.product.skuCode, name: item.product.name, unit: item.product.unit },
              })
            }
          />
        )
      }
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
  spinner: { marginTop: 24 },
  section: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 4,
  },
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
  error: { backgroundColor: colors.errorPale, borderColor: colors.errorLine, borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 6 },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
  errorHint: { color: colors.error, fontSize: 11, fontFamily: fonts.regular },
});
