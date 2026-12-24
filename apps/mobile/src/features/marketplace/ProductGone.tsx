import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { PlainBag } from '@/features/ui/PlainBag';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Back, BounceTint, useGroundTop } from './ProductHero';

/** The missing bag's outline, in a 100 by 130 box. */
const OUTLINE = 'M4 4 Q50 9 96 4 Q88 24 90 62 Q90 102 97 127 L3 127 Q10 102 10 62 Q12 24 4 4 Z M8 15 Q50 20 92 15';

/** A product that left the catalogue: its place on the shelf, empty, and the way back to the rest. */
export function ProductGone() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { marginTop, inset } = useGroundTop();
  // The drawing is 412 wide.
  const k = width / 412;

  return (
    <View>
      <View style={{ marginTop, paddingTop: inset + 8, backgroundColor: c.materialsPale }}>
        <BounceTint />
        <View style={styles.back}>
          <Back />
        </View>
        <View style={[styles.shelf, { height: 392 * k }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.bag, { left: -142 * k }]}>
            <PlainBag width={262 * k} />
          </View>
          <View style={[styles.bag, { right: -142 * k }]}>
            <PlainBag width={262 * k} />
          </View>
          <View style={[styles.outline, { left: 110 * k }]}>
            <Svg width={192 * k} height={250 * k} viewBox="0 0 100 130">
              <Path
                d={OUTLINE}
                fill={c.page}
                fillOpacity={0.34}
                stroke={c.ink}
                strokeWidth={1.04}
                strokeDasharray="3.6 2.9"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </Svg>
          </View>
        </View>
      </View>
      <View style={[styles.line, { backgroundColor: c.ink }]} />
      <View style={[styles.words, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
        <Text style={[textStyles.pageTitle, { color: c.ink }]} accessibilityRole="header">
          Not in the catalogue
        </Text>
        <Text style={[textStyles.body, styles.message, { color: c.ink }]}>This product is no longer in the catalogue.</Text>
        <View style={styles.action}>
          <Button label="See all materials" onPress={() => router.dismissTo('/materials')} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { alignItems: 'flex-start', paddingHorizontal: 16 },
  shelf: { marginTop: 20, overflow: 'hidden' },
  bag: { position: 'absolute', bottom: -40 },
  outline: { position: 'absolute', bottom: 4 },
  line: { height: 12 },
  words: { paddingTop: 32 },
  message: { marginTop: 12 },
  action: { marginTop: 28 },
});
