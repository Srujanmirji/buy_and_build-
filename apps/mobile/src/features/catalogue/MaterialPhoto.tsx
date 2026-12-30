import { useState } from 'react';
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

/** A material's photo filling its parent: with no photo, cement is an unbranded bag and the rest their group's icon. The words beside it say what it is. */
export function MaterialPhoto({ category, imageUrl, height, iconSize = 34 }: MaterialPhotoProps) {
  const c = useColors();
  const uri = smallCopy(imageUri(imageUrl, ASSET_BASE_URL));
  const [failed, setFailed] = useState<string | null>(null);
  const icon = isPictureName(category) ? PICTURE_ICONS[category] : 'blocks';
  const isCement = category === 'cement';
  // A cement bag is taller than its frame, and some carry a line at the foot saying the picture is a drawing: shown whole.
  // One that will not load gives way to the plain bag; the rest fall back to their icon inside Photo.
  if (uri && uri !== failed) {
    return (
      <Photo
        source={uri}
        isOnPlate
        isWhole={isCement}
        plateColor={c.tint}
        fallbackIcon={icon}
        iconSize={iconSize}
        onFail={isCement ? () => setFailed(uri) : undefined}
      />
    );
  }
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.plate, isCement && styles.standing, { backgroundColor: c.tint }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {isCement ? <PlainBag width={height * BAG_SHARE} /> : <Icon name={icon} size={iconSize} color={c.accent} />}
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  standing: { justifyContent: 'flex-end' },
});
