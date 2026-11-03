import { useMemo, useState } from 'react';
import { router } from 'expo-router';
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
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { formatINR } from '@buybuild/utils/formatters';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * Who is signed in, and the way in or out.
 *
 * Here because sign-in existed but nothing on any screen reached it or
 * reflected it, so there was no way to see whether a session survived a
 * restart. Replaced by the real account tab in task 4.1.
 */
function SessionBar() {
  const { user, isRestoring } = useSession();

  if (isRestoring) return <Text style={styles.muted}>Checking your session…</Text>;

  return (
    <View style={styles.sessionRow}>
      <Text style={styles.sessionText}>
        {user ? `Signed in as ${user.fullName ?? user.phone}` : 'Not signed in'}
      </Text>
      <View style={styles.sessionActions}>
        {/* Browsing properties needs no account, so this is always here. */}
        <Pressable onPress={() => router.push('/properties')} accessibilityRole="button">
          <Text style={styles.sessionAction}>Properties</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/services')} accessibilityRole="button">
          <Text style={styles.sessionAction}>Services</Text>
        </Pressable>
        {/* Orders and posting need an account, so they appear once there is one. */}
        {user && (
          <Pressable onPress={() => router.push('/orders')} accessibilityRole="button">
            <Text style={styles.sessionAction}>Orders</Text>
          </Pressable>
        )}
        {user && (
          <Pressable onPress={() => router.push('/sell')} accessibilityRole="button">
            <Text style={styles.sessionAction}>List something</Text>
          </Pressable>
        )}
        {/* Signing out moved into Account; the header has room for one
            account link, not two. */}
        <Pressable
          onPress={() => router.push(user ? '/account' : '/auth')}
          accessibilityRole="button"
        >
          <Text style={styles.sessionAction}>{user ? 'Account' : 'Sign in'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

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
  const { product, offers, sellerCount, fromPricePaise, isUnavailable } = group;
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
        <Text style={styles.label}>Delivering to</Text>
        <TextInput
          style={styles.pincodeInput}
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, '').slice(0, 6))}
          onBlur={() => isReady && setPincode(draft)}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          accessibilityLabel="Delivery pincode"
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
          ? 'Without a pincode you only see what we stock ourselves.'
          : isFromAccount
            ? 'From your account. Change it here to order somewhere else.'
            : `Sellers who deliver to ${pincode}.`}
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
  const { data, error, isPending, refetch, isRefetching } = useCatalogue();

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
          <View style={styles.titleRow}>
            <Text style={styles.title}>Materials</Text>
            {/* Nothing in the cart, nothing to say about it. */}
            {count > 0 && (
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
          <SessionBar />
          <DeliverTo />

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
            Nobody delivers materials to this pincode yet. Try another, or check back.
          </Text>
        ) : null
      }
      renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({ item }) => <ProductRow group={item} />}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 64, paddingBottom: 40, gap: 10 },
  header: { gap: 12, marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 28, fontFamily: fonts.heading, color: colors.ink },
  cartButton: { backgroundColor: colors.action, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 8 },
  cartButtonText: { color: colors.white, fontFamily: fonts.bold, fontSize: 12 },
  spinner: { marginTop: 24 },
  section: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 4,
  },
  sessionRow: {
    gap: 8,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sessionText: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, flexShrink: 1 },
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
  sessionActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 8 },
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
