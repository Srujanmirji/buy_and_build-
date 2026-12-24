import { View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';

/** The bundled cut-out is 900 by 432. */
const RATIO = 900 / 432;

/**
 * The drawn steel at a set width. Its bars are cut straight at the left, so it
 * stands against its parent's left edge and is never centred.
 */
export function CutSteel({ width }: { width: number }) {
  return (
    <View style={{ width, alignSelf: 'flex-start' }}>
      <CutOut name="steelCut" height={width / RATIO} />
    </View>
  );
}
