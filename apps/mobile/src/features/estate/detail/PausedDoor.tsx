import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A shut door with a "Paused" board on it, between two plants. The words beside it say the same. */
export function PausedDoor({ width }: { width: number }) {
  const c = useColors();
  return (
    <Svg
      width={width}
      height={(width * 300) / 372}
      viewBox="0 0 372 300"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d="M0 298.5H372" stroke={c.ink} strokeWidth={3} />
      <Rect x={116} y={60} width={140} height={237} rx={6} fill={c.ink} />
      <Rect x={128} y={72} width={116} height={225} fill={c.page} />
      <Path d="M186 72V297" stroke={c.ink} strokeWidth={3} />
      <Circle cx={176} cy={196} r={4.5} fill={c.ink} />
      <Circle cx={196} cy={196} r={4.5} fill={c.ink} />
      <Path d="M150 128L186 98L222 128" fill="none" stroke={c.ink} strokeWidth={3} />
      <Rect x={122} y={126} width={128} height={46} rx={10} fill={c.propertiesPale} stroke={c.ink} strokeWidth={3} />
      <SvgText x={186} y={156} textAnchor="middle" fontFamily={fonts.headingBlack} fontSize={21} fill={c.ink}>
        Paused
      </SvgText>
      <Path d="M58 297V262H92V297ZM280 297V262H314V297Z" fill={c.page} stroke={c.ink} strokeWidth={3} />
      <Path
        d="M75 262C75 238 60 230 52 226M75 262C75 236 84 226 98 220M75 262V214M297 262C297 238 282 230 274 226M297 262C297 236 306 226 320 220M297 262V214"
        fill="none"
        stroke={c.ink}
        strokeWidth={3}
        strokeLinecap="round"
      />
    </Svg>
  );
}
