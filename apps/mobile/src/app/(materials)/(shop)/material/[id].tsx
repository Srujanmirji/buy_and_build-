import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { PLATFORM_SELLER_KEY, sellerLabel } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import { groupByProduct } from '@/features/catalogue/grouping';
import { useCatalogue } from '@/features/catalogue/useCatalogue';
import { EnquireSheet, type EnquireTarget } from '@/features/marketplace/EnquireSheet';
import { rangeLabel } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { formatINR } from '@buybuild/utils/formatters';
import { colors, fonts, radius } from '@/lib/theme';

/** 1800 basis points is 18%. Whole percents, because every slab is one. */
function gstPercent(basisPoints: number): string {
  return `${basisPoints / 100}%`;
}

/**
 * One material's own page, and every seller who can deliver it here.
 *
 * It reads the same catalogue query the shelf does rather than its own
 * endpoint — one request, one cache, and no second copy of a price.
 *
 * It used to take the first row with this product's id. The catalogue sends
 * one row per seller, so with two sellers that was whichever the API happened
 * to return first — possibly the dearer one, with the cheaper never shown.
 * Now every seller is listed, cheapest first, and the buyer chooses. The cart
 * holds the offer chosen, so checkout bills that seller at that price.
 *
 * No star rating: nothing in the API can write one, so every rating in the
 * catalogue today is seed data.
 */
export default function MaterialDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, isPending } = useCatalogue();
  const [enquiry, setEnquiry] = useState<EnquireTarget | null>(null);

  const group = data ? groupByProduct(data.filter((row) => row.id === id))[0] : undefined;

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <ActivityIndicator />
      </View>
    );
  }

  // A missing product and an unreachable server are different answers, and
  // "not found" is a lie when nobody managed to look.
  if (error || !group) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <Text style={styles.errorText}>
          {error ? error.message : 'This product is no longer in the catalogue.'}
        </Text>
      </View>
    );
  }

  const { product, offers, offerCount } = group;
  const priced = offers.filter((offer) => offer.offerId !== null && offer.pricePaise !== null);
  // With the cart on, our own price is an offer to buy. Without it, only a real
  // seller is listed, counted or promised a call from.
  const sellers = MATERIALS_ORDERING ? priced : priced.filter((offer) => offer.sellerId);
  const sellerCount = MATERIALS_ORDERING ? offerCount : group.sellerCount;
  const uri = imageUri(product.imageUrl, ASSET_BASE_URL);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: product.brandName }} />

      {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" /> : null}

      <Text style={styles.category}>{product.categoryName}</Text>
      <Text style={styles.name}>{product.name}</Text>
      <Text style={styles.brand}>{product.brandName}</Text>

      {/*
        The server adds GST per line on top of every price below. Saying so
        here is the difference between a shelf price and a surprise at checkout.
      */}
      <Text style={styles.muted}>
        {MATERIALS_ORDERING
          ? `Prices plus ${gstPercent(product.gstRateBp)} GST, added at checkout.`
          : `Ranges include ${gstPercent(product.gstRateBp)} GST.`}
      </Text>

      {MATERIALS_ORDERING ? null : (
        <View style={styles.card}>
          <Text style={styles.price}>
            {product.priceRange ? rangeLabel(product.priceRange, product.unit) : 'Price on request'}
          </Text>
          <Text style={styles.muted}>
            {!product.priceRange
              ? 'No seller near you sells this yet.'
              : sellerCount > 0
                ? 'An estimate from the sellers near you. They quote their own price when they call.'
                : 'Estimated price'}
          </Text>
          <Pressable
            style={[styles.button, offerCount === 0 && styles.buttonDisabled]}
            disabled={offerCount === 0}
            onPress={() =>
              setEnquiry({ product: { skuCode: product.skuCode, name: product.name, unit: product.unit } })
            }
            accessibilityRole="button"
            accessibilityState={{ disabled: offerCount === 0 }}
          >
            <Text style={styles.buttonText}>Enquire now</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Specification</Text>
        {product.specification.trim() ? <Text style={styles.cardBody}>{product.specification}</Text> : null}
        {/* The admin's own list, in the order they set it. */}
        {(product.specs ?? []).map((spec) => (
          <Detail key={spec.label} label={spec.label} value={spec.value} />
        ))}
        {product.hsnCode ? <Detail label="HSN code" value={product.hsnCode} /> : null}
        <Detail label="SKU" value={product.skuCode} />
        {product.isQrVerified ? <Detail label="Verified" value="QR-verified batch" /> : null}
      </View>

      {product.description ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>About this product</Text>
          <Text style={styles.cardBody}>{product.description}</Text>
        </View>
      ) : null}

      {/* Our own price alone: there is nobody to name here. */}
      {sellerCount === 0 && offerCount > 0 ? null : (
        <Text style={styles.sectionTitle}>
          {sellerCount === 0
            ? 'Who sells this'
            : sellerCount === 1
              ? 'Sold by'
              : MATERIALS_ORDERING
                ? `${sellerCount} sellers deliver here · cheapest first`
                : `${sellerCount} sellers serve your area`}
        </Text>
      )}

      {offerCount === 0 ? (
        // Nobody sells it to this pincode: no price, and no button that
        // pretends there is something to add.
        <View style={styles.card}>
          <Text style={styles.price}>Price on request</Text>
          <Text style={styles.muted}>No seller lists this for your pincode yet.</Text>
        </View>
      ) : MATERIALS_ORDERING ? (
        sellers.map((offer, index) => (
          <SellerOffer key={offer.offerId} offer={offer} isCheapest={index === 0 && sellerCount > 1} />
        ))
      ) : (
        // Names only, never each seller's price: the range above is what a
        // buyer sees until a seller calls with their own.
        // Alphabetical, because cheapest-first would give the prices away.
        [...sellers]
          .sort((a, b) => sellerLabel(a.sellerName).localeCompare(sellerLabel(b.sellerName)))
          .map((offer) => <SellerName key={offer.offerId} offer={offer} />)
      )}
      <EnquireSheet target={enquiry} onClose={() => setEnquiry(null)} />
    </ScrollView>
  );
}

/** A seller who stocks this, opening their shop. */
function SellerName({ offer }: { offer: Sku }) {
  const seller = sellerLabel(offer.sellerName);
  const sellerId = offer.sellerId;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && sellerId ? styles.cardPressed : null]}
      disabled={!sellerId}
      onPress={() => sellerId && router.push(`/shop/${sellerId}`)}
      accessibilityRole={sellerId ? 'button' : undefined}
      accessibilityLabel={sellerId ? `${seller}, see everything they sell` : seller}
    >
      <View style={styles.sellerRow}>
        <Text style={styles.seller}>{seller}</Text>
        {sellerId ? <Text style={styles.link}>See shop ›</Text> : null}
      </View>
      <Text style={styles.muted}>{offer.inStock ? 'In stock' : 'Out of stock now'}</Text>
    </Pressable>
  );
}

/** One seller's terms — their price, stock, minimum — and the button that picks them. */
function SellerOffer({ offer, isCheapest }: { offer: Sku; isCheapest: boolean }) {
  const { add, heldSellers } = useCart();
  const seller = sellerLabel(offer.sellerName);
  // A seller held after an unanswered checkout: adding now would change what
  // the retry must send unchanged, and the cart couldn't undo it.
  const isHeld = heldSellers.includes(offer.sellerId ?? PLATFORM_SELLER_KEY);
  const canAdd = offer.inStock && !isHeld;
  const price = offer.pricePaise ?? 0;
  // The same fallback the cart uses: no minimum set means one.
  const minQty = Math.max(1, offer.minOrderQty ?? 1);

  return (
    <View style={[styles.card, isCheapest && styles.cardCheapest]}>
      <View style={styles.sellerRow}>
        <Text style={styles.seller}>{seller}</Text>
        {isCheapest ? <Text style={styles.cheapest}>Cheapest</Text> : null}
      </View>

      <View style={styles.priceRow}>
        <Text style={styles.price}>{formatINR(price)}</Text>
        <Text style={styles.unit}>per {offer.unit}</Text>
        {offer.mrpPaise != null && offer.mrpPaise > price && (
          <Text style={styles.mrp}>{formatINR(offer.mrpPaise)}</Text>
        )}
      </View>

      <Detail label="Availability" value={offer.inStock ? 'In stock' : 'Out of stock'} />
      {offer.deliveryTime ? <Detail label="Delivery" value={offer.deliveryTime} /> : null}
      {/* Written as the catalogue writes the unit. An added s turns kg into kgs. */}
      <Detail label="Minimum order" value={`${minQty} ${offer.unit}`} />

      {/*
        Adding starts at the minimum order quantity, not at one: the server
        refuses anything below it.
      */}
      <Pressable
        style={[styles.button, !canAdd && styles.buttonDisabled]}
        onPress={() => {
          add(offer);
          router.push('/cart');
        }}
        disabled={!canAdd}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canAdd }}
        accessibilityLabel={
          isHeld
            ? `Adding from ${seller} is locked until checkout hears back about your order`
            : offer.inStock
              ? `Add ${minQty} ${offer.unit} from ${seller} at ${formatINR(price)} each`
              : `${seller} is out of stock`
        }
      >
        <Text style={styles.buttonText}>
          {isHeld ? 'Locked for now' : offer.inStock ? `Add ${minQty} ${offer.unit} to cart` : 'Out of stock'}
        </Text>
      </Pressable>
      {isHeld ? (
        <Text style={styles.unit}>
          We didn’t hear back about your order from {seller}. Go to checkout and press Place order
          to check it.
        </Text>
      ) : null}
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: colors.page },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  image: { width: '100%', height: 220, borderRadius: radius.card, backgroundColor: colors.surfaceDim, marginBottom: 10 },
  category: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  name: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink },
  brand: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  sectionTitle: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 20,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink },
  unit: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  mrp: { fontSize: 12, fontFamily: fonts.regular, color: colors.placeholder, textDecorationLine: 'line-through' },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
    marginTop: 10,
  },
  cardCheapest: { borderColor: colors.ink },
  cardPressed: { backgroundColor: colors.surfaceDim },
  link: { fontSize: 13, fontFamily: fonts.bold, color: colors.actionText },
  cardTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  cardBody: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, lineHeight: 19 },
  sellerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  seller: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink, flexShrink: 1 },
  cheapest: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.success,
    backgroundColor: colors.successPale,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  detailValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonDisabled: { backgroundColor: colors.placeholder },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center' },
});
