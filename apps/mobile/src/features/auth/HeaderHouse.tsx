import { StyleSheet, View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { scale } from '@/lib/theme';

/** How far below its own space the house stands: the header's foot less the 34 the drawing leaves under it. */
const HANG = 46;
/** cut-house.webp is 900 by 499. */
const SHAPE = 900 / 499;

/**
 * The timber house under the words of a sign-in header, its foot behind the
 * card. `space` is the room it takes under the words, `width` the drawn width.
 * The header's `overlap` is 56.
 */
export function HeaderHouse({ space, width }: { space: number; width: number }) {
  return (
    <View style={{ height: space * scale }}>
      <View style={[styles.house, { width: width * scale }]}>
        <CutOut name="houseCut" height={(width / SHAPE) * scale} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  house: { position: 'absolute', right: 0, bottom: -HANG },
});
