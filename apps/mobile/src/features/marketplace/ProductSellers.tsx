import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ProductSellersState, SellerCard } from './sellerOffers';

const SHOWN = 3;

interface ProductSellersProps {
  /** Without a pincode or a shop the page says so itself, so those show nothing here. */
  state: ProductSellersState;
  retry: () => void;
  /** Every shop side by side, on its own page. */
  onCompare: () => void;
}

/** Who sells it near the buyer: the first three, cheapest first, each opening its shop. */
export function ProductSellers({ state, retry, onCompare }: ProductSellersProps) {
  const c = useColors();

  if (state.kind === 'loading') {
    return (
      <View style={styles.section}>
        <LoadingSkeleton label="Loading shops" variant="row" count={3} />
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <OverlapCard>
        <SectionTitle title="Who has it" variant="heading" />
        <Text style={[textStyles.body, { color: c.ink }]} accessibilityRole="alert">
          Prices could not be loaded.
        </Text>
        <View style={styles.retry}>
          <TextLink label="Try again" variant="strong" onPress={retry} />
        </View>
      </OverlapCard>
    );
  }

  if (state.kind !== 'ready') return null;
  const { cards } = state;
  return (
    <OverlapCard>
      <SectionTitle
        title="Who has it"
        variant="heading"
        action={{ label: cards.length === 1 ? 'See price' : `Compare ${cards.length}`, onPress: onCompare }}
      />
      {cards.slice(0, SHOWN).map((shop) => (
        <ShopRow key={shop.id} shop={shop} />
      ))}
    </OverlapCard>
  );
}

function ShopRow({ shop }: { shop: SellerCard }) {
  const c = useColors();
  // With large text the price goes under the name: beside it, it breaks the name mid-word.
  const { fontScale } = useWindowDimensions();
  const isStacked = fontScale > stackFromScale;
  const detail = [shop.isCheapest ? 'Cheapest near you' : null, shop.inStock ? shop.stock : 'Out of stock'].filter(Boolean).join(', ');
  const end = (
    <View style={[styles.end, isStacked && styles.under]}>
      {shop.price ? <Text style={[textStyles.rowTitle, { color: c.ink }]}>{shop.price}</Text> : null}
      {shop.inStock && shop.dispatch ? <Text style={[textStyles.note, { color: c.muted }]}>{shop.dispatch}</Text> : null}
    </View>
  );
  return (
    <Pressable
      onPress={() => router.push(`/shop/${shop.id}`)}
      accessibilityRole="button"
      accessibilityLabel={[shop.name, detail, shop.price, shop.dispatch].filter(Boolean).join(', ')}
      accessibilityHint="Opens the shop"
      style={({ pressed }) => [styles.row, isStacked && styles.oneLine, pressed && styles.pressed]}
    >
      <View style={[styles.circle, { backgroundColor: shop.isCheapest ? c.tint : c.surface }]}>
        <Icon name="shop" size={20} color={c.ink} />
      </View>
      <View style={[styles.words, !isStacked && { flexBasis: NAME_ROOM * Math.max(fontScale, 1) }]}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{shop.name}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text>
        {isStacked ? end : null}
      </View>
      {isStacked ? null : end}
    </Pressable>
  );
}

/** The least room for a name beside the price. It grows with the text, or the price goes under. */
const NAME_ROOM = 120;

const styles = StyleSheet.create({
  section: { marginTop: 12 },
  retry: { alignItems: 'flex-start' },
  row: { minHeight: 62, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 2, paddingVertical: 8 },
  // With the price inside the name's column there is nothing to wrap, and wrapping can split the name.
  oneLine: { flexWrap: 'nowrap' },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: NAME_ROOM, gap: 1 },
  end: { marginLeft: 'auto', alignItems: 'flex-end', gap: 1 },
  under: { marginLeft: 0, alignItems: 'flex-start' },
  pressed: { opacity: 0.75 },
});
