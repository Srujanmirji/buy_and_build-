import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { PlainBag } from '@/features/ui/PlainBag';
import { SearchPill } from '@/features/ui/SearchPill';
import { displayMaxScale, pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ShelfCard } from './grouping';
import { openMaterialSearch } from './openMaterialSearch';
import { cementNote, cementTop, isEstimate, shelfNote, shelfPrice } from './shelfLayout';

const BAG_WIDTH = 104 * scale;
/** Without cement listed yet, the bags still stand there. */
const EMPTY_BAGS = [0, 1, 2];

const openCard = (card: ShelfCard) => router.push(`/material/${card.group.product.skuCode}`);

/** The amber block the home opens with: the headline, search, three cement bags and their prices in a card over its foot. */
export function CementTop({ cards, pincode }: { cards: readonly ShelfCard[]; pincode: string | null }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const top = cementTop(cards);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View>
      <View style={[styles.hero, sides, { backgroundColor: c.materials }]}>
        <Text accessibilityRole="header" style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
          Compare prices from shops near you
        </Text>
        <View style={styles.search}>
          <SearchPill placeholder="Search cement, steel, tiles" onPress={() => openMaterialSearch('shop', { isTyping: true })} />
        </View>
        <View style={styles.bags}>
          {top.length === 0
            ? EMPTY_BAGS.map((bag) => (
                <View key={bag} style={styles.column}>
                  <PlainBag width={BAG_WIDTH} />
                </View>
              ))
            : top.map((card) => (
                <Pressable key={card.group.id} onPress={() => openCard(card)} accessible={false} focusable={false} style={styles.column}>
                  <PlainBag width={BAG_WIDTH} />
                </Pressable>
              ))}
        </View>
      </View>
      {top.length > 0 ? (
        <View style={[styles.card, { backgroundColor: c.page, marginLeft: sides.paddingLeft, marginRight: sides.paddingRight }]}>
          <View style={styles.prices}>
            {top.map((card) => {
              const { price } = shelfPrice(card, pincode);
              const isOurs = price !== undefined && isEstimate(card);
              // With a pincode and no price, the card says why, as every other material card does.
              const why = pincode !== null && !price ? shelfNote(card, pincode, false) : undefined;
              return (
                <Pressable
                  key={card.group.id}
                  onPress={() => openCard(card)}
                  accessibilityRole="button"
                  accessibilityLabel={[card.name, price, why, isOurs && 'estimated price'].filter(Boolean).join(', ')}
                  style={({ pressed }) => [styles.price, pressed && styles.pressed]}
                >
                  {price ? <Text style={[textStyles.rowTitle, styles.centre, { color: c.ink }]}>{price}</Text> : null}
                  <Text style={[textStyles.caption, styles.centre, { color: price ? c.muted : c.ink }]}>{card.name}</Text>
                  {why ? <Text style={[textStyles.caption, styles.centre, { color: c.muted }]}>{why}</Text> : null}
                  {isOurs ? (
                    <Text style={[textStyles.caption, styles.centre, { color: c.muted }]}>Estimated</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={[textStyles.caption, styles.centre, styles.note, { color: c.muted }]}>{cementNote(top, pincode)}</Text>
          <Button label="Compare cement prices" onPress={() => openMaterialSearch('shop', { category: 'cement' })} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 22, paddingBottom: 40 },
  search: { marginTop: 18 },
  bags: { marginTop: 14, minHeight: 166 * scale, flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, alignItems: 'center' },
  card: {
    marginTop: -40,
    paddingHorizontal: 12,
    paddingBottom: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  prices: { flexDirection: 'row' },
  price: { flex: 1, paddingTop: 14, paddingHorizontal: 4, paddingBottom: 12 },
  centre: { textAlign: 'center' },
  note: { marginBottom: 12 },
  pressed: { opacity: 0.75 },
});
