import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Sku } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { PLATFORM_SELLER_KEY, sellerLabel } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * Every seller as an offer to add to the cart. Drawn only while ordering is
 * switched on (`MATERIALS_ORDERING`); the design has no cart, so this keeps its
 * old look until one is drawn.
 */
export function CartOffers({ offers, sellerCount }: { offers: readonly Sku[]; sellerCount: number }) {
  if (offers.length === 0) {
    // Nobody sells it to this pincode: no price, and no button that
    // pretends there is something to add.
    return (
      <View style={styles.card}>
        <Text style={styles.price}>Price on request</Text>
        <Text style={styles.unit}>No seller lists this for your pincode yet.</Text>
      </View>
    );
  }
  const [first] = offers;
  return (
    <>
      {/* The server adds GST per line on top of every price below. Saying so here
          is the difference between a shelf price and a surprise at checkout. */}
      {first ? <Text style={styles.unit}>{`Prices plus ${first.gstRateBp / 100}% GST, added at checkout.`}</Text> : null}
      <Text style={styles.sectionTitle}>
        {sellerCount === 1 ? 'Sold by' : `${sellerCount} sellers deliver here · cheapest first`}
      </Text>
      {offers.map((offer, index) => (
        <SellerOffer key={offer.offerId} offer={offer} isCheapest={index === 0 && sellerCount > 1} />
      ))}
    </>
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
          router.dismissTo('/cart');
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
        <Text style={[styles.buttonText, !canAdd && styles.buttonTextDisabled]}>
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
  buttonDisabled: { backgroundColor: colors.raised },
  buttonTextDisabled: { color: colors.muted },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
});
