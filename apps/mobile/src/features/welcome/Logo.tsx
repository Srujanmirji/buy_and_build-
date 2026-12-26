import { Image, type ColorValue } from 'react-native';

const FILE = require('../../../assets/pictures/logo-white.png') as number;
/** The file is the three letters with no empty edges. */
export const LOGO_SHAPE = 230 / 516;

/** The logo's letters, white unless coloured. */
export function Logo({ width, color }: { width: number; color?: ColorValue }) {
  return (
    <Image
      source={FILE}
      accessibilityLabel="Buy N Build"
      accessibilityIgnoresInvertColors
      style={{ width, height: width * LOGO_SHAPE, tintColor: color }}
    />
  );
}
