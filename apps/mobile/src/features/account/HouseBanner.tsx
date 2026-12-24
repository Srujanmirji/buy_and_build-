import { Image, StyleSheet, View } from 'react-native';
import { PICTURES } from '@/features/ui/pictures';
import { useColors } from '@/lib/useColors';

/** Clear tint over the roof, as the drawing leaves sky there. */
const SKY = 8;
/** How much of the card's width each house is drawn across. */
const WIDTHS = { villaCut: '96%', houseCut: '92%' } as const;

/**
 * A house across the top of a card: nearly its width, roof first, cut off at
 * the foot. ponytail: a cut-out on the tint until features/ui/pictures has the
 * drawn photo crops with their own sky.
 */
export function HouseBanner({ name, height }: { name: 'villaCut' | 'houseCut'; height: number }) {
  const c = useColors();
  const source = PICTURES[name];
  const size = source === null ? null : Image.resolveAssetSource(source);
  return (
    <View
      style={[styles.ground, { height, backgroundColor: c.propertiesPale }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source === null || !size ? null : (
        <Image
          source={source}
          // height: undefined, or Image keeps the file's own height and ignores the ratio.
          style={[styles.picture, { width: WIDTHS[name], aspectRatio: size.width / size.height }]}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { overflow: 'hidden' },
  picture: { position: 'absolute', top: SKY, right: 0, height: undefined },
});
