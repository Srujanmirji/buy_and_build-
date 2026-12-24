import { Image, StyleSheet, View } from 'react-native';
import { CroppedPicture } from '@/features/ui/CroppedPicture';
import { Icon } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MIDDLE, kindArt } from './kindArt';

/** Width over height of the two cut-out houses, so they keep their shape. */
const VILLA_SHAPE = 818 / 419;
const HOUSE_SHAPE = 900 / 499;

interface BannerProps {
  kind: string;
  height: number;
  /** How far a cut-out stands below the banner's foot, where only its upper floors are drawn. */
  sunk?: number;
}

/** The picture across the head of a card: a house standing on the blue tint, or the kind's photo. Not read out. */
export function RequirementBanner({ kind, height, sunk = 0 }: BannerProps) {
  const c = useColors();
  const isHouse = kind === 'villa' || kind === 'independent_house';
  const { picture, icon } = kindArt(kind);
  const source = isHouse
    ? PICTURES[kind === 'villa' ? 'villaCut' : 'houseCut']
    : picture && PICTURES[picture];

  return (
    <View
      style={[styles.banner, { height, backgroundColor: c.propertiesPale }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source === null ? (
        <Icon name={icon} size={64} color={c.ink} />
      ) : isHouse ? (
        <Image
          source={source}
          style={[
            styles.house,
            { bottom: -sunk, aspectRatio: kind === 'villa' ? VILLA_SHAPE : HOUSE_SHAPE },
            // The short banner of my own list draws the house a little smaller than the board's tall one.
            sunk > 0 && styles.sunkHouse,
          ]}
        />
      ) : (
        <Image source={source} style={styles.photo} resizeMode="cover" />
      )}
    </View>
  );
}

/** The small square picture at the right of a card. Not read out. */
export function RequirementThumb({ kind }: { kind: string }) {
  const c = useColors();
  const { picture, icon, crop, thumbCrop } = kindArt(kind);
  const source = picture && PICTURES[picture];

  return (
    <View
      style={[styles.thumb, { backgroundColor: c.propertiesPale }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source === null ? (
        <Icon name={icon} size={32} color={c.ink} />
      ) : (
        <CroppedPicture source={source} crop={thumbCrop ?? crop ?? MIDDLE} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  // height: undefined, or Image keeps the file's own height and ignores the ratio.
  house: { position: 'absolute', right: -6, width: '94%', height: undefined },
  sunkHouse: { right: -4, width: '89%' },
  // The same: without both sides said, a bundled picture keeps the file's own size.
  photo: { width: '100%', height: '100%' },
  thumb: {
    width: 84,
    height: 84,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
