import Svg, { Path } from 'react-native-svg';
import { useColors } from '@/lib/useColors';

const AWNING = [20, 60, 100, 140, 180, 220];
const SHUTTER = [116, 129, 142, 155, 168, 181, 194];

/** A shop with its shutter down, for a business that is no longer listed. A drawing, not a picture of theirs. */
export function ShopShut() {
  const c = useColors();
  return (
    <Svg
      width="100%"
      viewBox="0 0 280 222"
      style={{ aspectRatio: 280 / 222 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d="M34 60h212v160H34z" fill={c.page} stroke={c.ink} strokeWidth={2.5} />
      <Path d="M58 100h164v110H58z" fill={c.servicesPale} stroke={c.ink} strokeWidth={2.5} />
      {SHUTTER.map((y) => (
        <Path key={y} d={`M58 ${y}h164`} stroke={c.ink} strokeOpacity={0.35} strokeWidth={2} />
      ))}
      <Path d="M122 197h36" stroke={c.ink} strokeWidth={5} strokeLinecap="round" />
      <Path d="M20 44l12-30h216l12 30z" fill={c.ink} />
      {AWNING.map((x, index) => (
        <Path
          key={x}
          d={`M${x} 44h40v34a20 20 0 0 1-40 0z`}
          fill={index % 2 ? c.page : c.services}
          stroke={c.ink}
          strokeWidth={2}
        />
      ))}
      <Path d="M4 220.5h272" stroke={c.ink} strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}
