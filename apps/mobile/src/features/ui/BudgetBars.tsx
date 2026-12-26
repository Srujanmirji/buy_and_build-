import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface BudgetBar {
  label: string;
  /** Small, under the figure: "a month". */
  note?: string;
  onPress: () => void;
  isSelected?: boolean;
}

/** Price ranges as boxes, two to a row. */
export function BudgetBars({ bars }: { bars: readonly BudgetBar[] }) {
  const c = useColors();
  return (
    <View style={styles.row}>
      {bars.map(({ label, note, onPress, isSelected = false }) => (
        <Pressable
          key={label}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={note ? `${label} ${note}` : label}
          accessibilityState={{ selected: isSelected }}
          style={({ pressed }) => [
            styles.box,
            {
              backgroundColor: isSelected ? c.tint : c.page,
              borderColor: isSelected ? c.accent : c.controlLine,
            },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{label}</Text>
          {note ? <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  box: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
});
