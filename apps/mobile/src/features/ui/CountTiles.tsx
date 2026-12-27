import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface CountTile {
  value: string | number;
  label: string;
  onPress?: () => void;
}

export interface CountTilesProps {
  tiles: readonly CountTile[];
}

/** Tinted tiles, each a number over its word. Larger text wraps them on to more rows. */
export function CountTiles({ tiles }: CountTilesProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.row}>
      {tiles.map(({ value, label, onPress }) => {
        const tile = [
          styles.tile,
          // Grows with the text or the number, so a tile moves to the next row before its word is broken.
          { minWidth: 80 * fontScale, backgroundColor: c.tint },
        ];
        const words = (
          <>
            <Text style={[textStyles.titleSmall, { color: c.ink }]}>{value}</Text>
            <Text style={[textStyles.note, { color: c.ink }]}>{label}</Text>
          </>
        );
        return onPress ? (
          <Pressable
            key={label}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${value} ${label}`}
            style={({ pressed }) => [...tile, pressed && styles.pressed]}
          >
            {words}
          </Pressable>
        ) : (
          <View key={label} style={tile} accessible accessibilityLabel={`${value} ${label}`}>
            {words}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexGrow: 1,
    maxWidth: '100%',
    minHeight: minTouch,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
});
