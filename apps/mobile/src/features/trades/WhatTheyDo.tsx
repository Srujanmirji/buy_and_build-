import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Photo } from '@/features/ui/Photo';
import { radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeLabel } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

/** A business's trades, two to a row: a picture of the trade, or its icon on the tint. */
export function WhatTheyDo({ trades }: { trades: readonly string[] }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  // Large text: a plain column, one to a row. A wrapping row cannot be trusted to break at 100%.
  const isStacked = fontScale >= stackFromScale;
  const basis = !isStacked && styles.half;
  return (
    <View style={[styles.grid, isStacked && styles.column]}>
      {trades.map((trade) => (
        <View
          key={trade}
          style={[styles.cell, basis]}
          accessible
          accessibilityLabel={tradeLabel(trade)}
        >
          <View style={styles.picture}>
            <Photo
              source={tradePicture(trade)}
              crop={tradeCrop(tradePicture(trade))}
              fallbackIcon={tradeIcon(trade)}
              iconSize={36}
              emptyColor={c.tint}
            />
          </View>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{tradeLabel(trade)}</Text>
        </View>
      ))}
      {/* Keeps a lone last one at half width. */}
      {!isStacked && trades.length % 2 === 1 ? <View style={[styles.cell, basis]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 12 },
  column: { flexDirection: 'column', flexWrap: 'nowrap' },
  cell: { flexGrow: 1, gap: 8 },
  half: { flexBasis: '47%' },
  picture: {
    height: 92 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
