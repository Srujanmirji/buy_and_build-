import { Image, StyleSheet, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { PICTURE_ICONS, PICTURES, type PictureName } from '@/features/ui/pictures';

/**
 * A bundled picture standing on the bottom edge of its space, as wide as its
 * own shape asks and smaller when the screen is narrower. Decorative: the words
 * beside it say what it means, so screen readers skip it.
 */
export function CutOut({ name, height }: { name: PictureName; height: number }) {
  const source = PICTURES[name];
  const size = source === null ? null : Image.resolveAssetSource(source);
  const ratio = size ? size.width / size.height : 1;

  return (
    <View
      style={[styles.ground, { height }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source === null ? (
        <Icon name={PICTURE_ICONS[name]} size={height / 2} />
      ) : (
        <Image
          source={source}
          // height: undefined, or Image keeps the file's own height and ignores the ratio.
          style={[styles.picture, { width: height * ratio, height: undefined, aspectRatio: ratio }]}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { alignItems: 'center', justifyContent: 'flex-end' },
  picture: { maxWidth: '100%' },
});
