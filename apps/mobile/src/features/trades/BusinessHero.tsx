import { Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ClockShade } from '@/features/ui/ClockShade';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ASSET_BASE_URL } from '@/lib/config';
import { pageEdge, radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';

interface BusinessHeroProps {
  trade: string;
  name: string;
  code: string;
  onBack: () => void;
}

/** A trade with no picture has only its icon, which needs no tall block of colour. */
const ICON_HERO = 180;

/** The website's page for this business, when the website's address is known. */
export function shareBusiness(name: string, code: string): string {
  return ASSET_BASE_URL
    ? `${name}\n${ASSET_BASE_URL}/services/${code}`
    : `${name}, listing ${code} on Buy N Build`;
}

/** The top of a business's page: a person of its trade on the tint, with Back and Share. */
export function BusinessHero({ trade, name, code, onBack }: BusinessHeroProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const cut = tradeCut(trade);
  const picture = cut ? null : tradePicture(trade);
  const share = () =>
    void Share.share({ message: shareBusiness(name, code) }).catch(() => undefined);

  return (
    <View
      style={[styles.hero, { height: insets.top + (cut || picture !== null ? 300 * scale : ICON_HERO), backgroundColor: c.tint }]}
    >
      {cut ? (
        <View style={styles.cut}>
          <CutOut name={cut} height={296 * scale} />
        </View>
      ) : picture === null ? (
        <View style={styles.icon}>
          <Icon name={tradeIcon(trade)} size={96} color={c.ink} />
        </View>
      ) : (
        <>
          <Photo source={picture} crop={tradeCrop(picture)} />
          <ClockShade />
        </>
      )}
      <View
        style={[
          styles.buttons,
          {
            top: insets.top + 8,
            left: pageEdge - 4 + insets.left,
            right: pageEdge - 4 + insets.right,
          },
        ]}
      >
        <RoundIconButton icon="chevronLeft" label="Back" onPress={onBack} />
        <RoundIconButton icon="share" label={`Share ${name}`} onPress={share} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    overflow: 'hidden',
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    borderCurve: 'continuous',
  },
  cut: { position: 'absolute', bottom: 0, alignSelf: 'center' },
  icon: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  buttons: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
});
