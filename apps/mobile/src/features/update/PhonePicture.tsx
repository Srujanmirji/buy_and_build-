import { StyleSheet, Text, View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { HouseShape } from '@/features/ui/HouseShape';
import { Icon } from '@/features/ui/Icon';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Page 2's drawing is 260 by 560; every part scales with it. */
const s = (drawn: number) => drawn * scale;

/** From the phone's top to the foot of the house in it, where the sheet's top edge goes. */
export const HOUSE_FOOT = s(535);

/** The phone with the app in it, above "Please update". Decoration only. */
export function PhonePicture() {
  const c = useColors();
  return (
    <View
      style={[styles.phone, { backgroundColor: c.ink }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.screen, { backgroundColor: c.page }]}>
        <Text style={[textStyles.titleSmall, styles.name, { color: c.ink }]} maxFontSizeMultiplier={1}>
          Buy N Build
        </Text>
        <View style={styles.house}>
          <HouseShape width={s(212)} height={s(470)} roof={s(62)} fill={c.propertiesPale} />
        </View>
        <View style={[styles.download, { backgroundColor: c.ink }]}>
          <Icon name="download" size={s(52)} color={c.onInk} />
        </View>
        <View style={styles.villa}>
          <CutOut name="houseCut" height={s(131)} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: { width: s(260), height: s(560), padding: s(10), borderRadius: s(44), borderCurve: 'continuous' },
  screen: { flex: 1, overflow: 'hidden', borderRadius: s(34), borderCurve: 'continuous' },
  name: { position: 'absolute', top: s(30), left: 0, right: 0, textAlign: 'center' },
  house: { position: 'absolute', top: s(78), left: s(14) },
  download: {
    position: 'absolute',
    top: s(176),
    left: s(72),
    width: s(96),
    height: s(96),
    borderRadius: radius.sheet,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  villa: { position: 'absolute', top: s(394), left: s(2), width: s(236) },
});
