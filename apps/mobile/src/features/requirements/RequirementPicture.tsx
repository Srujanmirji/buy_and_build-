import { StyleSheet, View } from 'react-native';
import { CroppedPicture } from '@/features/ui/CroppedPicture';
import { Icon } from '@/features/ui/Icon';
import { PICTURES } from '@/features/ui/pictures';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MIDDLE, kindArt } from './kindArt';

/** The small square picture that stands for a kind of property on a card. Not read out. */
export function RequirementThumb({ kind }: { kind: string }) {
  const c = useColors();
  const { picture, icon, crop, thumbCrop } = kindArt(kind);
  const source = picture && PICTURES[picture];

  return (
    <View
      style={[styles.thumb, { backgroundColor: c.tint }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source === null ? (
        <Icon name={icon} size={30} color={c.accent} />
      ) : (
        <CroppedPicture source={source} crop={thumbCrop ?? crop ?? MIDDLE} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: {
    width: 76,
    height: 76,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
