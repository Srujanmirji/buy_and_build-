import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { oneOf } from './productWords';
import type { SellerCard } from './sellerOffers';

interface SellerCompareCardProps {
  seller: SellerCard;
  unit: string;
  onEnquire: () => void;
}

/** One seller to compare: their price, stock and dispatch, asking them alone, and their shop. The cheapest is on amber. */
export function SellerCompareCard({ seller, unit, onEnquire }: SellerCompareCardProps) {
  const c = useColors();
  const isBest = seller.isCheapest;
  // Grey is unreadable on amber, so the best card keeps to navy.
  const quiet = isBest ? c.ink : c.muted;
  const openShop = () => router.push(`/shop/${seller.id}`);
  const pill = isBest ? c.page : seller.inStock ? c.materialsPale : c.raised;
  const note = seller.inStock ? seller.dispatch : 'Ask the seller when';

  return (
    <View style={[styles.card, { backgroundColor: isBest ? c.materials : c.page, borderColor: isBest ? c.materials : c.line }]}>
      <View style={styles.head}>
        <View style={styles.who}>
          {isBest ? <Text style={[textStyles.noteStrong, { color: c.ink }]}>Cheapest near you</Text> : null}
          <Text style={[isBest ? textStyles.heading : textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
            {seller.name}
          </Text>
          <View style={styles.status}>
            <View style={[styles.pill, { backgroundColor: pill }]}>
              <Text style={[textStyles.captionStrong, { color: c.ink }]}>{seller.inStock ? seller.stock : 'Out of stock'}</Text>
            </View>
            {note ? <Text style={[textStyles.note, { color: quiet }]}>{note}</Text> : null}
          </View>
        </View>
        {seller.price ? (
          <View style={styles.price}>
            <Text
              style={[isBest ? textStyles.display : textStyles.title, { color: c.ink }]}
              maxFontSizeMultiplier={displayMaxScale}
            >
              {seller.price}
            </Text>
            <Text style={[textStyles.caption, { color: quiet }]}>{`${oneOf(unit)}, incl. GST`}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Enquire" variant="secondary" onPress={onEnquire} accessibilityLabel={`Enquire: ${seller.name}`} />
        </View>
        <View style={styles.action}>
          {isBest ? (
            // Drawn white on the amber, which no button variant is.
            <Pressable
              onPress={openShop}
              accessibilityRole="button"
              accessibilityLabel={`See shop: ${seller.name}`}
              style={({ pressed }) => [styles.white, { backgroundColor: c.page }, pressed && styles.pressed]}
            >
              <Text style={[textStyles.button, { color: c.ink }]}>See shop</Text>
            </Pressable>
          ) : (
            <Button label="See shop" variant="quiet" onPress={openShop} accessibilityLabel={`See shop: ${seller.name}`} />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  // A narrow phone puts the price under the name rather than squeeze it.
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  who: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  status: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  pill: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius.badge, borderCurve: 'continuous' },
  price: { flexShrink: 0, marginLeft: 'auto', alignItems: 'flex-end' },
  actions: { marginTop: 14, flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  white: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
