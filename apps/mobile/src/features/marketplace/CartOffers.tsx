import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Sku } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { PLATFORM_SELLER_KEY, sellerLabel } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StickyAction } from '@/features/ui/StickyAction';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { manyOf } from './productWords';

/** The same fallback the cart uses: no minimum set means one. */
const minimumOf = (offer: Sku) => Math.max(1, offer.minOrderQty ?? 1);
const countOf = (offer: Sku) => `${minimumOf(offer)} ${minimumOf(offer) === 1 ? offer.unit : manyOf(offer.unit)}`;

/** Adding one seller's offer to the basket, or why it cannot be. */
function useAdding(offer: Sku) {
  const { add, heldSellers } = useCart();
  const seller = sellerLabel(offer.sellerName);
  // A seller held after an unanswered checkout: adding now would change what
  // the retry must send unchanged, and the cart couldn't undo it.
  const isHeld = heldSellers.includes(offer.sellerId ?? PLATFORM_SELLER_KEY);
  return {
    isHeld,
    button: {
      // Adding starts at the minimum order quantity, not at one: the server refuses anything below it.
      label: isHeld ? 'Locked for now' : offer.inStock ? `Add ${countOf(offer)}` : 'Out of stock',
      onPress: () => {
        add(offer);
        router.dismissTo('/cart');
      },
      disabled: !offer.inStock || isHeld,
      accessibilityLabel: isHeld
        ? `Adding from ${seller} is locked until checkout hears back about your order`
        : offer.inStock
          ? `Add ${countOf(offer)} from ${seller} at ${formatINR(offer.pricePaise ?? 0)} each`
          : `${seller} is out of stock`,
    },
  };
}

/** Every seller as an offer to add to the basket. Drawn only while ordering is switched on (`MATERIALS_ORDERING`). */
export function CartOffers({ offers, sellerCount }: { offers: readonly Sku[]; sellerCount: number }) {
  const c = useColors();
  const [first] = offers;
  return (
    <View style={styles.section}>
      <SectionTitle title={first === undefined ? 'Who has it' : sellerCount === 1 ? 'Sold by' : `${sellerCount} sellers deliver here`} />
      {first === undefined ? (
        // Nobody sells it to this pincode: no price, and no button that pretends there is something to add.
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>Price on request</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>No seller lists this for your pincode yet.</Text>
        </View>
      ) : (
        <>
          {/* The server adds GST per line on top of every price below. Saying so here
              is the difference between a shelf price and a surprise at checkout. */}
          <Text style={[textStyles.note, { color: c.muted }]}>{`Prices plus ${first.gstRateBp / 100}% GST, added at checkout.`}</Text>
          {offers.map((offer, index) => (
            <SellerOffer key={offer.offerId} offer={offer} isCheapest={index === 0 && sellerCount > 1} />
          ))}
        </>
      )}
    </View>
  );
}

/** One seller's terms: their price, stock and minimum, and the button that picks them. The cheapest is on the tint. */
function SellerOffer({ offer, isCheapest }: { offer: Sku; isCheapest: boolean }) {
  const c = useColors();
  const { isHeld, button } = useAdding(offer);
  const seller = sellerLabel(offer.sellerName);
  const price = offer.pricePaise ?? 0;
  // Grey is too faint on the tint.
  const quiet = isCheapest ? c.ink : c.muted;

  return (
    <View style={[styles.card, { backgroundColor: isCheapest ? c.tint : c.page }]}>
      <View style={styles.head}>
        <View style={styles.who}>
          {isCheapest ? <Text style={[textStyles.noteStrong, { color: c.ink }]}>Cheapest near you</Text> : null}
          <Text style={[textStyles.heading, { color: c.ink }]}>{seller}</Text>
          <Badge label={offer.inStock ? 'In stock' : 'Out of stock'} tone={offer.inStock ? 'good' : 'danger'} />
        </View>
        <View style={styles.price}>
          <Text style={[textStyles.cardPrice, { color: c.ink }]}>{formatINR(price)}</Text>
          <Text style={[textStyles.note, { color: quiet }]}>per {offer.unit}</Text>
          {offer.mrpPaise != null && offer.mrpPaise > price ? (
            <Text style={[textStyles.note, styles.mrp, { color: quiet }]}>{formatINR(offer.mrpPaise)}</Text>
          ) : null}
        </View>
      </View>
      <FactRows
        facts={[...(offer.deliveryTime ? [{ label: 'Delivery', value: offer.deliveryTime }] : []), { label: 'Smallest order', value: countOf(offer) }]}
      />
      <Button {...button} variant={isCheapest ? 'dark' : 'soft'} size="small" isStretched />
      {isHeld ? (
        <Text style={[textStyles.note, { color: quiet }]}>
          We didn’t hear back about your order from {seller}. Go to checkout and press Place order to check it.
        </Text>
      ) : null}
    </View>
  );
}

/** The cheapest offer pinned to the foot of the page. */
export function AddBar({ offer }: { offer: Sku }) {
  const { button } = useAdding(offer);
  return (
    <StickyAction price={formatINR((offer.pricePaise ?? 0) * minimumOf(offer))} note={`${countOf(offer)}, plus GST`}>
      <Button {...button} />
    </StickyAction>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 20, gap: 10 },
  card: { padding: 14, gap: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  // A narrow phone puts the price under the name rather than squeeze it.
  head: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  who: { flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 6 },
  price: { marginLeft: 'auto', alignItems: 'flex-end' },
  mrp: { textDecorationLine: 'line-through' },
});
