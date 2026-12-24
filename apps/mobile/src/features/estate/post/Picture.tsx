import { Image, type DimensionValue, type ImageStyle, type StyleProp } from 'react-native';
import { PICTURES, type PictureName } from '@/features/ui/pictures';

/**
 * A bundled picture at a given width, as tall as its own shape asks: the homes
 * that stand in the posting cards, placed by `style`. Decorative.
 */
export function Picture({ name, width, style }: { name: PictureName; width: DimensionValue; style?: StyleProp<ImageStyle> }) {
  const source = PICTURES[name];
  if (source === null) return null;
  const { width: across, height: down } = Image.resolveAssetSource(source);
  return (
    <Image
      source={source}
      // height: undefined, or Image keeps the file's own height and ignores the ratio.
      style={[{ width, height: undefined, aspectRatio: across / down }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no"
      accessibilityIgnoresInvertColors
    />
  );
}
