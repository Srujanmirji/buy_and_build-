import { StyleSheet, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PlainBag } from '@/features/ui/PlainBag';
import { isPictureName, PICTURE_ICONS } from '@/features/ui/pictures';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri, smallCopy } from '@/lib/images';
import { useColors } from '@/lib/useColors';

/** The bag's width for each point of the picture's height: it stands on the foot with a little room over it. */
const BAG_SHARE = 0.68;

interface MaterialPhotoProps {
  category: string;
  imageUrl: string | null | undefined;
  /** The parent's height, which sizes the bag. The parent also sets the corners and hides the overflow. */
  height: number;
  iconSize?: number;
}

/** A material's photo filling its parent: cement as an unbranded bag, its group's icon when there is no photo. The words beside it say what it is. */
export function MaterialPhoto({ category, imageUrl, height, iconSize = 34 }: MaterialPhotoProps) {
  const c = useColors();
  const uri = category === 'cement' ? null : smallCopy(imageUri(imageUrl, ASSET_BASE_URL));
  const icon = isPictureName(category) ? PICTURE_ICONS[category] : 'blocks';
  if (uri) return <Photo source={uri} isOnPlate plateColor={c.tint} fallbackIcon={icon} iconSize={iconSize} />;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.plate, category === 'cement' && styles.standing, { backgroundColor: c.tint }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {category === 'cement' ? <PlainBag width={height * BAG_SHARE} /> : <Icon name={icon} size={iconSize} color={c.accent} />}
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  standing: { justifyContent: 'flex-end' },
});
