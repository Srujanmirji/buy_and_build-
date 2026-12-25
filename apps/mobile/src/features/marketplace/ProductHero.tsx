import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Image, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Sku } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { PlainBag } from '@/features/ui/PlainBag';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { OpensPhotos } from './ProductPhotoRow';
import { productShareMessage } from './productWords';

/** How far the tint reaches above an iPhone's scroll view, so that pulling it down shows no white. */
const BOUNCE = 600;
/** How far the picture stands above the ground's foot, and below the status bar. */
const FOOT = 30;
const HEAD = 26;
/** A plain bag is 134 high for every 100 wide. */
const BAG_SHAPE = 100 / 134;

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/materials'));

export const Back = () => <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />;

type Pictured = Pick<Sku, 'category' | 'imageUrl'>;

/**
 * The ground's height over its width, status bar included, and how far the card
 * comes up over it. A cement bag stands taller than a stack of bars, as drawn.
 */
export const groundOf = (category: string) =>
  category === 'cement' ? { ratio: 392 / 412, lift: 52 } : { ratio: 326 / 412, lift: 48 };

/** The product's photo, whole, on the pale ground. Cement is always an unbranded bag: no company's bags are shown here. */
export function ProductPicture({ product, height }: { product: Pictured; height: number }) {
  const c = useColors();
  const uri = product.category === 'cement' ? null : imageUri(product.imageUrl, ASSET_BASE_URL);
  const [failed, setFailed] = useState<string | null>(null);
  const hasPhoto = uri !== null && uri !== failed;

  const stand = () => {
    if (hasPhoto) {
      return (
        <Image
          source={{ uri }}
          resizeMode="contain"
          onError={() => setFailed(uri)}
          style={styles.photo}
          accessibilityIgnoresInvertColors
        />
      );
    }
    if (product.category === 'cement') return <PlainBag width={height * BAG_SHAPE} />;
    return (
      <View style={styles.none}>
        <Icon name="box" size={48} color={c.ink} />
        <Text style={[textStyles.note, { color: c.ink }]}>No photo</Text>
      </View>
    );
  };

  return (
    // Multiply drops a catalogue photo's white ground onto the pale one.
    <View
      style={[styles.picture, hasPhoto && styles.blend, { height }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {stand()}
    </View>
  );
}

function ShareProduct({ product }: { product: Pick<Sku, 'name' | 'skuCode'> }) {
  const share = () =>
    void Share.share({ message: productShareMessage(product.name, product.skuCode, ASSET_BASE_URL) }).catch(() => undefined);
  return <RoundIconButton icon="share" label="Share" onPress={share} />;
}

/** iPhone insets the scroll view below the status bar, so only there is the ground pulled back up. */
export function useGroundTop() {
  const insets = useSafeAreaInsets();
  return { marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0, inset: insets.top };
}

/** More of the tint above a ground, for an iPhone pulled down past its top. */
export function BounceTint() {
  const c = useColors();
  if (process.env.EXPO_OS !== 'ios') return null;
  return <View style={[styles.bounce, { backgroundColor: c.materialsPale }]} />;
}

/** The top of a product's page: its picture on the materials tint, back and share over it. */
export function ProductGround({ product }: { product: Sku }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { marginTop, inset } = useGroundTop();
  const height = Math.round(width * groundOf(product.category).ratio);

  return (
    <View style={[styles.ground, { marginTop, height, backgroundColor: c.materialsPale }]}>
      <BounceTint />
      <View style={styles.standing}>
        <OpensPhotos product={product}>
          <ProductPicture product={product} height={height - inset - HEAD - FOOT} />
        </OpensPhotos>
      </View>
      <View style={[styles.buttons, styles.over, { top: inset + 8 }]}>
        <Back />
        <ShareProduct product={product} />
      </View>
    </View>
  );
}

/**
 * The whole top of a product with no seller to show: its name between the two
 * buttons, the picture, and the panel that says why, pulled over the picture's foot.
 */
export function ProductLead({ product, lift, children }: { product: Sku; lift: number; children: ReactNode }) {
  const c = useColors();
  const { marginTop, inset } = useGroundTop();
  return (
    <View style={[styles.ground, { marginTop, paddingTop: inset + 8, backgroundColor: c.materialsPale }]}>
      <BounceTint />
      <View style={styles.buttons}>
        <Back />
        <Text style={[textStyles.heading, styles.name, { color: c.ink }]} accessibilityRole="header">
          {product.name}
        </Text>
        <ShareProduct product={product} />
      </View>
      <View style={styles.leadPicture}>
        <OpensPhotos product={product}>
          <ProductPicture product={product} height={Math.round(386 * scale)} />
        </OpensPhotos>
      </View>
      <View style={{ marginTop: -lift }}>{children}</View>
    </View>
  );
}

/** Still blocks where the picture and the price card will be. */
export function ProductLoading() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { marginTop, inset } = useGroundTop();
  return (
    <View>
      <View style={{ marginTop, height: Math.round(width * groundOf('cement').ratio), backgroundColor: c.surface }} />
      <View style={[styles.buttons, styles.over, { top: (process.env.EXPO_OS === 'ios' ? 0 : inset) + 8 }]}>
        <Back />
      </View>
      <View style={styles.blocks} accessible accessibilityRole="progressbar" accessibilityLabel="Loading product">
        <View style={[styles.title, { backgroundColor: c.raised }]} />
        <View style={[styles.price, { backgroundColor: c.raised }]} />
        <View style={[styles.button, { backgroundColor: c.surface }]} />
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>Loading product</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { isolation: 'isolate' },
  bounce: { position: 'absolute', left: 0, right: 0, top: -BOUNCE, height: BOUNCE, pointerEvents: 'none' },
  standing: { position: 'absolute', left: 4, right: 4, bottom: FOOT },
  picture: { alignItems: 'center', justifyContent: 'flex-end' },
  blend: { mixBlendMode: 'multiply' },
  photo: { width: '100%', height: '100%' },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16 },
  over: { position: 'absolute', left: 0, right: 0 },
  name: { flex: 1, textAlign: 'center' },
  leadPicture: { marginTop: 30, paddingHorizontal: 56 },
  blocks: { padding: pageEdge, gap: 14 },
  title: { width: '70%', height: 24, borderRadius: radius.badge },
  price: { width: '55%', height: 38, borderRadius: radius.badge },
  button: { height: 52, borderRadius: radius.control, marginTop: 8 },
  note: { textAlign: 'center' },
});
