import { useState } from 'react';
import { Image, Share, StyleSheet, Text, View } from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { SectionStrip } from '@/features/navigation/SectionStrip';
import { Icon } from '@/features/ui/Icon';
import { PlainBag } from '@/features/ui/PlainBag';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { OpensPhotos } from './ProductPhotoRow';
import { productShareMessage } from './productWords';

const PANEL = 300 * scale;
/** The bricks at the panel's foot, 46 high: the picture stands on them. */
const BRICKS = 46;
/** A plain bag is 134 high for every 100 wide. */
const BAG_SHAPE = 100 / 134;

type Pictured = Pick<Sku, 'category' | 'imageUrl'>;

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
      <View style={[styles.none, { backgroundColor: c.tint }]}>
        <Icon name="blocks" size={48} color={c.accent} />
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

/** The bar over a product's page: back, its name and Share. */
export function ProductHeader({ product }: { product: Pick<Sku, 'name' | 'skuCode'> }) {
  const share = () =>
    void Share.share({ message: productShareMessage(product.name, product.skuCode, ASSET_BASE_URL) }).catch(() => undefined);
  return <ScreenHeader leading="back" isPinned title={product.name} right={<HeaderButton icon="share" label="Share" onPress={share} />} />;
}

/** The product's picture on the materials tint, standing on a row of bricks. */
export function ProductPanel({ product }: { product: Sku }) {
  const c = useColors();
  // A photo's white ground blends into a light panel only.
  const hasPhoto = product.category !== 'cement' && imageUri(product.imageUrl, ASSET_BASE_URL) !== null;
  return (
    <View style={[styles.panel, { backgroundColor: hasPhoto ? c.plate : c.tint }]}>
      <View style={styles.bricks}>
        <SectionStrip section="materials" />
      </View>
      <View style={styles.standing}>
        <OpensPhotos product={product}>
          <ProductPicture product={product} height={PANEL - BRICKS - 20} />
        </OpensPhotos>
      </View>
    </View>
  );
}

/** Still blocks where the picture and the cards will be. */
export function ProductLoading() {
  const c = useColors();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading product">
      <View style={{ height: PANEL, backgroundColor: c.tint }} />
      <View style={styles.blocks}>
        {[88, 132, 200].map((height) => (
          <View key={height} style={[styles.block, { height, backgroundColor: c.page }]}>
            <View style={[styles.line, { backgroundColor: c.raised }]} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // `isolation` keeps a photo's multiply to the panel.
  panel: { height: PANEL, justifyContent: 'flex-end', overflow: 'hidden', isolation: 'isolate' },
  bricks: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  standing: { paddingHorizontal: 32, marginBottom: BRICKS },
  picture: { alignItems: 'center', justifyContent: 'flex-end' },
  blend: { mixBlendMode: 'multiply' },
  photo: { width: '100%', height: '100%' },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  blocks: { padding: pageEdge, paddingTop: 12, gap: 12 },
  block: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  line: { width: '55%', height: 24, borderRadius: radius.control },
});
