import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface CountTile {
  value: string | number;
  label: string;
  onPress?: () => void;
}

export interface CountTilesProps {
  tiles: readonly CountTile[];
  tone?: SectionTone;
  /** Which tile takes the section's strong colour. */
  highlight?: number;
  /** `large`: a home's or a business's own facts, in bigger type, the highlighted one wider. */
  size?: 'standard' | 'large';
}

/** Tinted tiles, each a number over its word. Larger text wraps them on to more rows. */
export function CountTiles({ tiles, tone = 'properties', highlight, size = 'standard' }: CountTilesProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const { fill, pale } = toneColors(tone);
  const isLarge = size === 'large';
  return (
    <View style={styles.row}>
      {tiles.map(({ value, label, onPress }, index) => {
        const tile = [
          styles.tile,
          isLarge && styles.large,
          isLarge && index === highlight && styles.wider,
          // Grows with the text, so a tile moves to the next row before its word is broken.
          { flexBasis: 80 * fontScale, backgroundColor: index === highlight ? fill : pale },
        ];
        const words = (
          <>
            <Text
              style={[isLarge ? textStyles.title : textStyles.titleSmall, { color: c.ink }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {value}
            </Text>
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
    minHeight: minTouch,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  large: { paddingVertical: 12, borderRadius: radius.tile },
  wider: { flexGrow: 1.35 },
  pressed: { opacity: 0.75 },
});
