import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { SellerStorePage } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MATERIALS_ORDERING } from './materialsOrdering';
import { ProductPicture } from './ProductHero';
import { priceWords, type ShopRow } from './productWords';

export type ShopProduct = SellerStorePage['items'][number];

/** What a card shows and does, the same for all three shapes. */
function cardOf(product: ShopProduct, onEnquire: (product: ShopProduct) => void) {
  const { price, caption } = priceWords(product.priceRange, product.unit);
  return {
    product,
    name: product.name,
    price,
    caption: product.inStock ? caption : ['Out of stock now', caption].filter(Boolean).join('\n'),
    onPress: () => router.push(`/material/${product.skuCode}`),
    action: MATERIALS_ORDERING
      ? undefined
      : { label: 'Enquire', onPress: () => onEnquire(product), accessibilityLabel: `Enquire about ${product.name}` },
  };
}

type Card = ReturnType<typeof cardOf>;

/** One row of the shop: a wide card, two tiles, or a card with its picture at the side. */
export function ShopProductRow({ row, onEnquire }: { row: ShopRow<ShopProduct>; onEnquire: (product: ShopProduct) => void }) {
  const Shape = { wide: WideCard, pair: Tile, square: SideCard }[row.kind];
  const cards = row.items.map((product) => <Shape key={product.skuCode} {...cardOf(product, onEnquire)} />);
  if (row.kind !== 'pair') return cards;
  return (
    <View style={styles.pair}>
      {cards}
      {/* Keeps one product at the end of a shop to its half. */}
      {row.items.length === 1 ? <View style={styles.half} /> : null}
    </View>
  );
}

/**
 * The same picture as the product's own page: the whole photo, and cement as an
 * unbranded bag. `bleed` is how far a bag runs off the card's foot, as drawn.
 */
function Art({ product, onPress, height, bleed, style }: Card & { height: number; bleed: number; style: StyleProp<ViewStyle> }) {
  return (
    // The words are the button a screen reader meets; this only widens the touch.
    <Pressable onPress={onPress} accessible={false} focusable={false} style={style}>
      <View style={{ marginBottom: product.category === 'cement' ? -bleed : 0 }}>
        <ProductPicture product={product} height={height * scale} />
      </View>
    </Pressable>
  );
}

function Words({ name, price, caption, onPress, isTile = false, style }: Card & { isTile?: boolean; style: ViewStyle }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, price, caption].filter(Boolean).join(', ')}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      <Text style={[isTile ? textStyles.labelSmall : textStyles.heading, { color: c.ink }]}>{name}</Text>
      <Text style={[isTile ? textStyles.heading : textStyles.titleSmall, { color: c.ink }]}>{price}</Text>
      {/* Ink on the tint; slate is for the white tiles. */}
      {caption ? (
        <Text style={[isTile ? textStyles.caption : textStyles.note, { color: isTile ? c.muted : c.ink }]}>{caption}</Text>
      ) : null}
    </Pressable>
  );
}

function Enquire({ action, style }: Card & { style: ViewStyle }) {
  if (!action) return null;
  return (
    <View style={style}>
      <Button label={action.label} variant="secondary" onPress={action.onPress} accessibilityLabel={action.accessibilityLabel} />
    </View>
  );
}

/** Words over the top, the picture at the lower left with Enquire beside it. */
function WideCard(card: Card) {
  const c = useColors();
  const isBag = card.product.category === 'cement';
  return (
    <View style={[styles.wide, { backgroundColor: c.materialsPale }]}>
      <Words {...card} style={styles.wideWords} />
      {/* A bag stands clear of the edge; a landscape photo starts at it. */}
      <Art {...card} height={isBag ? 200 : 178} bleed={14} style={isBag ? styles.wideBag : styles.widePhoto} />
      <Enquire {...card} style={styles.wideAction} />
    </View>
  );
}

function Tile(card: Card) {
  const c = useColors();
  const isBag = card.product.category === 'cement';
  return (
    <View style={[styles.tile, { backgroundColor: c.page, borderColor: c.line }]}>
      <Art {...card} height={isBag ? 163 : 158} bleed={18} style={[styles.tileArt, { backgroundColor: c.materialsPale }]} />
      <Words {...card} isTile style={styles.tileWords} />
      <Enquire {...card} style={styles.tileAction} />
    </View>
  );
}

function SideCard(card: Card) {
  const c = useColors();
  const isBag = card.product.category === 'cement';
  return (
    <View style={[styles.side, { backgroundColor: c.materialsPale }]}>
      <Art {...card} height={isBag ? 220 : 178} bleed={14} style={[styles.sideArt, !isBag && styles.sidePhoto]} />
      <View style={styles.sideWords}>
        <Words {...card} style={styles.target} />
        <Enquire {...card} style={styles.sideAction} />
      </View>
    </View>
  );
}

const shape = { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' } as const;

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  // `isolation` keeps a photo's multiply to its own card.
  wide: { minHeight: 290 * scale, isolation: 'isolate', ...shape },
  wideWords: { paddingTop: 20, paddingHorizontal: 18 },
  wideBag: { marginTop: 'auto', marginLeft: 10, width: 150 * scale },
  widePhoto: { marginTop: 'auto', marginBottom: 8, width: 237 * scale },
  wideAction: { position: 'absolute', right: 16, bottom: 16, minWidth: 116 },
  tile: { flex: 1, borderWidth: 1, ...shape },
  tileArt: { height: 158 * scale, justifyContent: 'flex-end', overflow: 'hidden', isolation: 'isolate' },
  tileWords: { flexGrow: 1, padding: 12, gap: 2 },
  tileAction: { padding: 12, paddingTop: 0 },
  side: { minHeight: 236 * scale, flexDirection: 'row', gap: 12, isolation: 'isolate', ...shape },
  sideArt: { width: '46%', justifyContent: 'flex-end' },
  sidePhoto: { paddingBottom: 8 },
  sideWords: { flex: 1, paddingTop: 20, paddingRight: 16, paddingBottom: 16 },
  target: { minHeight: 48 },
  sideAction: { marginTop: 'auto', paddingTop: 12 },
  pressed: { opacity: 0.75 },
});
