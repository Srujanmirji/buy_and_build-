import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { oneOf } from './productWords';
import type { SellerCard } from './sellerOffers';

interface SellerCompareCardProps {
  seller: SellerCard;
  unit: string;
  onEnquire: () => void;
}

/** One seller to compare: their price, stock and dispatch, asking them alone, and their shop. The cheapest is on the tint. */
export function SellerCompareCard({ seller, unit, onEnquire }: SellerCompareCardProps) {
  const c = useColors();
  const isBest = seller.isCheapest;
  // With large text the price goes under the name: beside it, it breaks the name mid-word.
  const { fontScale } = useWindowDimensions();
  const isStacked = fontScale > stackFromScale;
  // Grey is too faint on the tint.
  const quiet = isBest ? c.ink : c.muted;
  const note = seller.inStock ? seller.dispatch : 'Ask when it is back';

  return (
    <View style={[styles.card, { backgroundColor: isBest ? c.tint : c.page }]}>
      <View style={[styles.head, isStacked && styles.column]}>
        <View style={!isStacked && [styles.who, { flexBasis: NAME_ROOM * Math.max(fontScale, 1) }]}>
          {isBest ? <Text style={[textStyles.noteStrong, { color: c.ink }]}>Cheapest near you</Text> : null}
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {seller.name}
          </Text>
          <View style={styles.status}>
            <Badge label={seller.inStock ? seller.stock : 'Out of stock'} tone={seller.inStock ? 'good' : 'danger'} />
            {note ? <Text style={[textStyles.note, { color: quiet }]}>{note}</Text> : null}
          </View>
        </View>
        {seller.price ? (
          <View style={[styles.price, isStacked && styles.under]}>
            <Text style={[isBest ? textStyles.cardPrice : textStyles.price, { color: c.ink }]}>{seller.price}</Text>
            <Text style={[textStyles.note, { color: quiet }]}>{`${oneOf(unit)}, incl. GST`}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Enquire" variant="secondary" size="small" isStretched onPress={onEnquire} accessibilityLabel={`Enquire: ${seller.name}`} />
        </View>
        <View style={styles.action}>
          <Button
            label="See shop"
            // The soft button is the tint itself, which this card already is.
            variant={isBest ? 'dark' : 'soft'}
            size="small"
            isStretched
            onPress={() => router.push(`/shop/${seller.id}`)}
            accessibilityLabel={`See shop: ${seller.name}`}
          />
        </View>
      </View>
    </View>
  );
}

/** The least room for a name beside the price. It grows with the text, or the price goes under. */
const NAME_ROOM = 150;

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  // A narrow phone puts the price under the name rather than squeeze it.
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  who: { flexGrow: 1, flexShrink: 1, flexBasis: NAME_ROOM },
  status: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  price: { flexShrink: 0, marginLeft: 'auto', alignItems: 'flex-end' },
  // Large text: a plain column. A wrapping row kept the price beside the name and split it.
  column: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  under: { marginLeft: 0, alignItems: 'flex-start' },
  actions: { marginTop: 12, flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
});
