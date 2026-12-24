import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeLabel } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

/** The design's heights: two photos down the left, pale tiles down the right. */
const PHOTO_HEIGHTS = [234, 128] as const;
const PALE_HEIGHTS = [112, 112, 128] as const;

/** A business's trades: its main two as pictures of the trade, the rest as pale tiles with their icons. */
export function WhatTheyDo({ trades }: { trades: readonly string[] }) {
  // Two trades stand side by side; with more, the first two are stacked and the rest face them.
  const isPair = trades.length === 2;
  const photos = isPair ? [] : trades.slice(0, 2);
  const rest = isPair ? [] : trades.slice(2);

  if (isPair) {
    return (
      <View style={styles.columns}>
        {trades.map((trade) => (
          <View key={trade} style={styles.even}>
            <PhotoTrade trade={trade} height={PHOTO_HEIGHTS[1]} />
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.columns}>
      <View style={styles.wide}>
        {photos.map((trade, index) => (
          <PhotoTrade key={trade} trade={trade} height={PHOTO_HEIGHTS[index] ?? PHOTO_HEIGHTS[1]} />
        ))}
      </View>
      {rest.length > 0 ? (
        <View style={styles.even}>
          {rest.map((trade, index) => (
            <PaleTrade
              key={trade}
              trade={trade}
              height={PALE_HEIGHTS[index % PALE_HEIGHTS.length] ?? PALE_HEIGHTS[0]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PhotoTrade({ trade, height }: { trade: string; height: number }) {
  const c = useColors();
  return (
    <View
      style={[styles.tile, { minHeight: height * scale }]}
      accessible
      accessibilityLabel={tradeLabel(trade)}
    >
      <Photo
        source={tradePicture(trade)}
        crop={tradeCrop(tradePicture(trade))}
        fallbackIcon={tradeIcon(trade)}
        iconSize={44}
        emptyColor={c.servicesPale}
      />
      <View style={styles.plate}>
        <PhotoLabel label={tradeLabel(trade)} />
      </View>
    </View>
  );
}

function PaleTrade({ trade, height }: { trade: string; height: number }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.tile,
        styles.pale,
        { minHeight: height * scale, backgroundColor: c.servicesPale },
      ]}
      accessible
      accessibilityLabel={tradeLabel(trade)}
    >
      <Icon name={tradeIcon(trade)} size={28} color={c.ink} />
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{tradeLabel(trade)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: 10 },
  wide: { flex: 1.15, gap: 10 },
  even: { flex: 1, gap: 10 },
  tile: { flexGrow: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  plate: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  pale: { justifyContent: 'space-between', gap: 12, padding: 14 },
});
