import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoTile } from '@/features/ui/PhotoTile';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradePlural } from './providerDisplay';
import { HOME_SMALL, HOME_TILES } from './tradeLayout';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

/** A column of the two is this wide on the 412 frame. */
const COLUMN = 180;

/** "Find by trade" on Services' Home: four large pictures, then six small ones. */
export function TradeTiles({ onOpen }: { onOpen: (trade: string) => void }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Grows with the text, so three to a row becomes two before a word is broken.
  const basis = 96 * scale * fontScale;
  const side = width < 340 ? 4 : 8;
  return (
    <View style={styles.all}>
      <View style={styles.columns}>
        {HOME_TILES.map((column) => (
          <View key={column[0].trade} style={styles.column}>
            {column.map(({ trade, height }) => (
              <PhotoTile
                key={trade}
                photo={tradePicture(trade)}
                crop={tradeCrop(tradePicture(trade))}
                label={tradePlural(trade)}
                icon={tradeIcon(trade)}
                tone="services"
                ratio={height / COLUMN}
                onPress={() => onOpen(trade)}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.grid}>
        {HOME_SMALL.map((trade) => (
          <Pressable
            key={trade}
            onPress={() => onOpen(trade)}
            accessibilityRole="button"
            accessibilityLabel={tradePlural(trade)}
            style={({ pressed }) => [
              styles.small,
              { flexBasis: basis, backgroundColor: c.page, borderColor: c.line },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.photo}>
              {tradePicture(trade) === null ? (
                <Icon name={tradeIcon(trade)} size={32} color={c.ink} />
              ) : (
                <Photo source={tradePicture(trade)} crop={tradeCrop(tradePicture(trade))} />
              )}
            </View>
            <View style={[styles.label, { paddingHorizontal: side }]}>
              <Text style={[textStyles.noteStrong, { color: c.ink }]}>{tradePlural(trade)}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 12 },
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  small: {
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photo: { height: 78 * scale, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: {
    flexGrow: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 6,
  },
  pressed: { opacity: 0.75 },
});
