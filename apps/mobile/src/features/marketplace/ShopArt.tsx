import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PlainBag } from '@/features/ui/PlainBag';
import { scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const SCALLOPS = Array.from({ length: 11 }, (_, index) => index * 36);
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/** Two unbranded bags at the right of the shop's name. */
export function ShopBags() {
  return (
    <View style={styles.bags} {...HIDDEN}>
      <View style={styles.back}>
        <PlainBag width={116 * scale} />
      </View>
      <View style={styles.front}>
        <PlainBag width={142 * scale} />
      </View>
    </View>
  );
}

/** A shop with its awning out and its shelves bare. */
export function ShopFront() {
  const c = useColors();
  return (
    <View {...HIDDEN}>
      <Svg width={252 * scale} height={206 * scale} viewBox="0 0 220 180">
        <Path d="M20 40H200V180H20Z" fill={c.page} />
        <Path d="M34 70H186V180H34Z" fill={c.materialsPale} />
        <Path d="M34 96H186M34 126H186M34 156H186M34 70V180M186 70V180" stroke={c.ink} strokeWidth={4} />
        {SCALLOPS.slice(0, 8).map((_, index) => (
          <Path
            key={index}
            d={`M${10 + index * 25} 18H${35 + index * 25}V52a12.5 12.5 0 0 1 -25 0Z`}
            fill={index % 2 === 0 ? c.page : c.ink}
          />
        ))}
        <Path d="M10 16H210" stroke={c.ink} strokeWidth={5} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** The striped awning across a shop front, `width` wide. */
export function Awning({ width }: { width: number }) {
  const c = useColors();
  return (
    <View {...HIDDEN}>
      <Svg width={width} height={(width * 88) / 396} viewBox="0 0 396 88">
        {SCALLOPS.map((x, index) => (
          <Path key={x} d={`M${x} 0H${x + 36}V70a18 18 0 0 1 -36 0Z`} fill={index % 2 === 0 ? c.page : c.ink} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  bags: { width: 218 * scale, height: 188 * scale },
  back: { position: 'absolute', right: 100 * scale, bottom: 12 },
  front: { position: 'absolute', right: 18 * scale, bottom: 0 },
});
