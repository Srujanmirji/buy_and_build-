import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { iconTileColumns, NARROW_WIDTH } from './iconTileColumns';

interface IconTilesProps<T extends string> {
  /** The question, read out before each tile's word. */
  legend: string;
  options: readonly { value: T; label: string }[];
  icons: Partial<Record<T, IconName>>;
  values: readonly T[];
  onChange: (values: T[]) => void;
  columns: 2 | 3;
  /** In place of the columns' own least height (96 for two, 112 for three). */
  height?: number;
  /** Six long words, as the PG charges board draws them: smaller, with less at the sides. */
  isDense?: boolean;
}

/** Choose several, each a tile with a picture: what the rent covers. */
export function IconTiles<T extends string>({ legend, options, icons, values, onChange, columns, height, isDense = false }: IconTilesProps<T>) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const perRow = iconTileColumns(columns, width, fontScale);
  // Under this width a third of the row has no room for "bathroom" inside the drawn 12 sides.
  const isTight = isDense || (perRow === 3 && width < NARROW_WIDTH);
  const toggle = (value: T) =>
    onChange(options.map((option) => option.value).filter((each) => (each === value ? !values.includes(each) : values.includes(each))));
  const rows = Array.from({ length: Math.ceil(options.length / perRow) }, (_, row) => options.slice(row * perRow, (row + 1) * perRow));

  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0]?.value} style={styles.row}>
          {row.map((option) => {
            const isOn = values.includes(option.value);
            const ink = isOn ? c.onInk : c.ink;
            const icon = icons[option.value];
            // A single long word ("Housekeeping") is set smaller rather than broken in two.
            const isOneWord = !option.label.includes(' ');
            return (
              <Pressable
                key={option.value}
                onPress={() => toggle(option.value)}
                accessibilityRole="checkbox"
                accessibilityLabel={`${legend}: ${option.label}`}
                accessibilityState={{ checked: isOn }}
                style={({ pressed }) => [
                  styles.tile,
                  columns === 3 && styles.tall,
                  height !== undefined && { minHeight: height },
                  isTight && styles.tight,
                  { backgroundColor: isOn ? c.ink : c.page, borderColor: isOn ? c.ink : c.controlLine },
                  pressed && styles.pressed,
                ]}
              >
                {icon ? <Icon name={icon} size={30} color={ink} /> : null}
                <Text
                  style={[isDense ? textStyles.noteStrong : textStyles.labelSmall, { color: ink }]}
                  numberOfLines={isOneWord ? 1 : undefined}
                  adjustsFontSizeToFit={isOneWord}
                >
                  {option.label}
                </Text>
                {isOn ? (
                  <View style={styles.check}>
                    <Icon name="check" size={22} color={c.properties} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {/* Keeps a short last row's tiles the same width as the others. */}
          {Array.from({ length: perRow - row.length }, (_, index) => (
            <View key={index} style={styles.gap} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 96,
    paddingTop: 14,
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  tall: { minHeight: 112 },
  tight: { paddingHorizontal: 9 },
  gap: { flex: 1 },
  check: { position: 'absolute', top: 12, right: 10 },
  pressed: { transform: [{ scale: 0.97 }] },
});
