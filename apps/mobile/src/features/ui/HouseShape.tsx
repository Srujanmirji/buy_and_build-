import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { housePath } from './housePath';

export interface HouseShapeProps {
  width: number;
  height: number;
  /** Peak to shoulders. A quarter of the width, as most are drawn. */
  roof?: number;
  fill: ColorValue;
  stroke?: ColorValue;
  strokeWidth?: number;
  /** Rounding of the peak and shoulders. 0 for the small sharp houses of a step bar. */
  radius?: number;
}

/** The house outline at exactly the size asked for. A background: never read out, never touched. */
export function HouseShape({ width, height, roof = width / 4, fill, stroke, strokeWidth = 1.5, radius = 9 }: HouseShapeProps) {
  // Half the line falls outside its path, so the path is drawn that far inside the box.
  const inset = stroke === undefined ? 0 : strokeWidth / 2;
  return (
    <Svg
      width={width}
      height={height}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={housePath(width - inset * 2, height - inset * 2, roof, radius)}
        x={inset}
        y={inset}
        fill={fill}
        stroke={stroke}
        strokeWidth={stroke === undefined ? 0 : strokeWidth}
        strokeLinejoin="round"
      />
    </Svg>
  );
}
