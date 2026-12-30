import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts, palettes, scale, textStyles } from '@/lib/theme';

const WIDTH = 100;
const HEIGHT = 134;
const BODY = 'M8 9Q50 3 92 9Q98 68 93 126Q50 132 7 126Q2 68 8 9Z';
const TOP_SEAL = 'M8 9Q50 3 92 9L93.5 25Q50 20 6.5 25Z';
const BOTTOM_SEAL = 'M6 108Q50 113 94 108L93 126Q50 132 7 126Z';
const STITCHES = 'M10 17Q50 12 90 17';

/** A white bag with black print, in both themes. */
const c = palettes.light.neutral;

/**
 * A cement bag with no maker's mark: we ship no company's brand. Decorative, so
 * not read out. `label` is the word printed on it, short enough for one line.
 */
export function PlainBag({ width, label = 'Cement' }: { width: number; label?: string }) {
  return (
    <Svg
      width={width}
      height={(width * HEIGHT) / WIDTH}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={BODY} fill={c.page} />
      <Path d={TOP_SEAL} fill={c.line} />
      <Path d={BOTTOM_SEAL} fill={c.line} />
      <Path d={STITCHES} fill="none" stroke={c.ink} strokeWidth={1.5} strokeDasharray="3 3" />
      <Path d={BODY} fill="none" stroke={c.controlLine} strokeWidth={1.5} strokeLinejoin="round" />
      <Rect x={11} y={50} width={78} height={34} rx={6} fill={c.ink} />
      <SvgText
        x={WIDTH / 2}
        y={73}
        textAnchor="middle"
        fill={c.onInk}
        fontFamily={fonts.bold}
        // The size before it is scaled for the screen: the drawing scales as a whole.
        fontSize={textStyles.button.fontSize / scale}
      >
        {label}
      </SvgText>
    </Svg>
  );
}
