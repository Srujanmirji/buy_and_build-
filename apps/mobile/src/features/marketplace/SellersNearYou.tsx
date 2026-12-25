import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { CategoryPicture } from '@/features/catalogue/CategoryPicture';
import { CutSteel } from '@/features/catalogue/CutSteel';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
import { PlainBag } from '@/features/ui/PlainBag';
import { TextLink } from '@/features/ui/TextLink';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri, smallCopy } from '@/lib/images';
import { displayMaxScale, pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { EnquireTarget } from './enquiry';
import { MATERIALS_ORDERING } from './materialsOrdering';
import type { NearbySellerCard } from './nearbySellers';
import { useNearbySellers } from './useMarketplace';

/** The card drawn 324 wide, and the amber behind its top half. */
const DRAWN_WIDTH = 324;
const CARD_WIDTH = DRAWN_WIDTH * scale;
const FLOOD = 356 * scale;
/** The awning's thirteen scallops. */
const SCALLOPS = Array.from({ length: 13 }, (_, index) => index);
const SCALLOP = 'M0 0H24.92V25.54a12.46 12.46 0 0 1-24.92 0Z';
/** Where the bags stand on a 324 wide shelf: beside the steel, or on their own. */
const BAGS_BY_STEEL = [
  { left: 160, bottom: -11, width: 88 },
  { left: 218, bottom: -13, width: 98 },
];
const BAGS_ALONE = [
  { left: 54, bottom: -13, width: 98 },
  { left: 172, bottom: -13, width: 98 },
];

interface SellersNearYouProps {
  pincode: string | null;
  /** The page's own enquiry sheet. */
  onEnquire: (target: EnquireTarget) => void;
  /** What follows the shops, shown only while there are shops. */
  children?: ReactNode;
}

/**
 * Each shop that serves the buyer's pincode, as a shopfront on the section's amber.
 *
 * It says nothing without a pincode, while it loads, or when nobody delivers
 * there: the materials around it stay, and search says when a product has no seller.
 */
export function SellersNearYou({ pincode, onEnquire, children }: SellersNearYouProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { state, retry } = useNearbySellers(pincode);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  if (state.kind !== 'ready' && state.kind !== 'error') return null;
  // One card never runs past a narrow screen.
  const cardWidth = Math.min(CARD_WIDTH, width - 56);

  return (
    <View style={styles.section}>
      {/* Behind the top half of the cards; behind the whole of a short error. */}
      <View style={[styles.flood, state.kind === 'error' ? styles.floodAll : styles.floodTop, { backgroundColor: c.materials }]} />
      <View style={[styles.head, sides]}>
        <Text accessibilityRole="header" style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
          Sellers near you
        </Text>
        <Text style={[textStyles.body, styles.lead, { color: c.ink }]}>
          Shops that serve {pincode}. Enquire with one, or see everything they sell.
        </Text>
      </View>
      {state.kind === 'error' ? (
        <View style={[styles.failed, sides]}>
          <Text style={[textStyles.body, { color: c.ink }]} accessibilityRole="alert">
            {state.error.message}
          </Text>
          <TextLink label="Try again" variant="strong" onPress={retry} />
        </View>
      ) : (
        // A list, so that the shops off screen do not load their pictures.
        <FlatList
          horizontal
          data={state.cards}
          keyExtractor={(seller) => seller.id}
          initialNumToRender={2}
          windowSize={3}
          showsHorizontalScrollIndicator={false}
          style={styles.list}
          contentContainerStyle={[styles.row, sides]}
          renderItem={({ item }) => (
            <View style={[styles.card, { width: cardWidth, backgroundColor: c.page }]}>
              <SellerCardBody seller={item} k={cardWidth / DRAWN_WIDTH} onEnquire={onEnquire} />
            </View>
          )}
        />
      )}
      {state.kind === 'ready' ? children : null}
    </View>
  );
}

interface SellerCardBodyProps {
  seller: NearbySellerCard;
  k: number;
  onEnquire: (target: EnquireTarget) => void;
}

function SellerCardBody({ seller, k, onEnquire }: SellerCardBodyProps) {
  const c = useColors();
  const open = () => router.push(`/shop/${seller.id}`);

  return (
    <View style={styles.clip}>
      <ShopFront seller={seller} k={k} />
      <View style={styles.body}>
        <Text accessibilityRole="header" style={[textStyles.heading, { color: c.ink }]}>
          {seller.name}
        </Text>
        <Text style={[textStyles.note, styles.count, { color: c.muted }]}>{seller.countLabel}</Text>
        <View style={styles.badges}>
          {seller.categories.map((category) => (
            <View key={category.slug} style={[styles.badge, { backgroundColor: c.materialsPale }]}>
              <Text style={[textStyles.captionStrong, { color: c.ink }]}>{category.name}</Text>
            </View>
          ))}
        </View>
        <View style={styles.products}>
          {seller.products.map((product, index) => (
            <Pressable
              key={product.skuCode}
              onPress={() => router.push(`/material/${product.skuCode}`)}
              accessibilityRole="button"
              accessibilityLabel={[product.name, product.price, product.caption].filter(Boolean).join(', ')}
              style={({ pressed }) => [styles.product, index > 0 && { borderTopWidth: 1, borderTopColor: c.line }, pressed && styles.pressed]}
            >
              <View style={styles.productWords}>
                <Text style={[textStyles.bodySmall, { color: c.ink }]}>{product.name}</Text>
                {product.caption ? <Text style={[textStyles.caption, { color: c.muted }]}>{product.caption}</Text> : null}
              </View>
              <Text style={[textStyles.rowTitle, styles.price, { color: c.ink }]}>{product.price}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.buttons}>
          {MATERIALS_ORDERING ? null : (
            <View style={styles.button}>
              <Button
                label="Enquire"
                variant="secondary"
                onPress={() => onEnquire({ seller: { id: seller.id, businessName: seller.name } })}
                accessibilityLabel={`Enquire with ${seller.name}`}
              />
            </View>
          )}
          <View style={styles.button}>
            <Button
              label={`See all ${seller.productCount}`}
              variant="quiet"
              onPress={open}
              accessibilityLabel={`See all ${seller.countLabel} from ${seller.name}`}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

/** A striped awning over what the shop sells, standing on a navy shelf. */
function ShopFront({ seller, k }: { seller: NearbySellerCard; k: number }) {
  const c = useColors();

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Clipped above the shelf, so that the bags stand a little into it, as drawn. */}
      <View style={[styles.front, { height: 176 * k, backgroundColor: c.materialsPale }]}>
        <Stock seller={seller} k={k} />
        <View style={styles.awning}>
          <Svg width="100%" height={38} viewBox="0 0 324 38" preserveAspectRatio="none">
            {SCALLOPS.map((index) => (
              <Path key={index} d={SCALLOP} x={index * 24.92} fill={index % 2 === 0 ? c.page : c.ink} />
            ))}
          </Svg>
        </View>
      </View>
      <View style={[styles.shelf, { backgroundColor: c.ink }]} />
    </View>
  );
}

/**
 * The drawn steel and plain bags for a shop that sells them. Any other shop
 * shows its own product photos, or a picture of its main category. `k` is the
 * card's width over the drawn 324.
 */
function Stock({ seller, k }: { seller: NearbySellerCard; k: number }) {
  const c = useColors();
  const sells = (slug: string) => seller.categories.some((each) => each.slug === slug);
  const hasSteel = sells('steel');
  const hasCement = sells('cement');

  if (hasSteel || hasCement) {
    return (
      <>
        {hasSteel ? (
          <View style={styles.steel}>
            <CutSteel width={176 * k} />
          </View>
        ) : null}
        {hasCement
          ? (hasSteel ? BAGS_BY_STEEL : BAGS_ALONE).map((bag) => (
              <View key={bag.left} style={[styles.bag, { left: bag.left * k, bottom: bag.bottom * k }]}>
                <PlainBag width={bag.width * k} />
              </View>
            ))
          : null}
      </>
    );
  }
  const pictured = seller.products.filter((product) => product.imageUrl);
  if (pictured.length === 0) return <CategoryPicture slug={seller.categories[0]?.slug ?? ''} />;
  // Alone, a photo fills the card's width, too large for the small copy.
  const sizeOf = (uri: string | null) => (pictured.length > 1 ? smallCopy(uri) : uri);
  return (
    <View style={styles.photos}>
      {pictured.map((product) => (
        <View key={product.skuCode} style={styles.photo}>
          <Photo source={sizeOf(imageUri(product.imageUrl, ASSET_BASE_URL))} isOnPlate plateColor={c.materialsPale} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 36 },
  flood: { position: 'absolute', top: 0, left: 0, right: 0 },
  floodTop: { height: FLOOD },
  floodAll: { bottom: 0 },
  head: { paddingTop: 22 },
  lead: { marginTop: 6 },
  failed: { marginTop: 18, paddingBottom: 22, alignItems: 'flex-start' },
  list: { marginTop: 18 },
  row: { gap: 12, paddingBottom: 36 },
  card: { borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card },
  clip: { flexGrow: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  front: { overflow: 'hidden' },
  shelf: { height: 4 },
  steel: { position: 'absolute', left: 0, bottom: 0 },
  bag: { position: 'absolute' },
  photos: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  photo: { flex: 1 },
  awning: { position: 'absolute', top: 0, left: 0, right: 0 },
  body: { flexGrow: 1, padding: 16 },
  count: { marginTop: 2, marginBottom: 10 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { minHeight: 28, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.badge, justifyContent: 'center' },
  products: { marginTop: 8, marginBottom: 14 },
  // The price drops under the name when large text leaves no room for both.
  product: { minHeight: 58, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2, paddingVertical: 6 },
  productWords: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  price: { flexShrink: 1 },
  buttons: { marginTop: 'auto', flexDirection: 'row', gap: 8 },
  button: { flex: 1 },
  pressed: { opacity: 0.75 },
});
