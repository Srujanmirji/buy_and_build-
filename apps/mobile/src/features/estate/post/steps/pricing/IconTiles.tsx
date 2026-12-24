import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface IconTilesProps<T extends string> {
  /** The question, read out before each tile's word. */
  legend: string;
  options: readonly { value: T; label: string }[];
  icons: Partial<Record<T, IconName>>;
  values: readonly T[];
  onChange: (values: T[]) => void;
  columns: 2 | 3;
}

/** Choose several, each a tile with a picture: what the rent covers. */
export function IconTiles<T extends string>({ legend, options, icons, values, onChange, columns }: IconTilesProps<T>) {
  const c = useColors();
  const toggle = (value: T) =>
    onChange(options.map((option) => option.value).filter((each) => (each === value ? !values.includes(each) : values.includes(each))));
  const rows = Array.from({ length: Math.ceil(options.length / columns) }, (_, row) => options.slice(row * columns, (row + 1) * columns));

  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0]?.value} style={styles.row}>
          {row.map((option) => {
            const isOn = values.includes(option.value);
            const ink = isOn ? c.onInk : c.ink;
            const icon = icons[option.value];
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
                  { backgroundColor: isOn ? c.ink : c.page, borderColor: isOn ? c.ink : c.controlLine },
                  pressed && styles.pressed,
                ]}
              >
                {icon ? <Icon name={icon} size={30} color={ink} /> : null}
                <Text style={[columns === 2 ? textStyles.labelSmall : textStyles.noteStrong, { color: ink }]}>{option.label}</Text>
                {isOn ? (
                  <View style={styles.check}>
                    <Icon name="check" size={22} color={c.properties} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {/* Keeps a short last row's tiles the same width as the others. */}
          {Array.from({ length: columns - row.length }, (_, index) => (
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
    paddingHorizontal: 9,
    paddingBottom: 12,
    gap: 8,
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  tall: { minHeight: 112 },
  gap: { flex: 1 },
  check: { position: 'absolute', top: 12, right: 10 },
  pressed: { transform: [{ scale: 0.97 }] },
});
