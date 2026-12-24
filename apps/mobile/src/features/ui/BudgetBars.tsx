import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { radius, textStyles, type Palette } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface BudgetBar {
  /** The small words above the amount: "Under", "₹50 L to". */
  top?: string;
  label: string;
  onPress: () => void;
  isSelected?: boolean;
}

export interface BudgetBarsProps {
  bars: readonly BudgetBar[];
  tone?: SectionTone;
}

const SHORTEST = 92;
const STEP = 34;

/** The section's tint deepening to its colour. Only Properties is drawn, and has steps between. */
function fills(c: Palette, tone: SectionTone): string[] {
  const { fill, pale } = toneColors(tone);
  return tone === 'properties'
    ? [pale, c.propertiesStep1, c.propertiesStep2, fill]
    : [pale, pale, fill, fill];
}

/** Price ranges as bars that grow with the price, standing on a navy line. */
export function BudgetBars({ bars, tone = 'properties' }: BudgetBarsProps) {
  const c = useColors();
  const steps = fills(c, tone);
  return (
    <View style={[styles.row, { borderColor: c.ink }]}>
      {bars.map(({ top, label, onPress, isSelected = false }, index) => {
        const color = isSelected ? c.onInk : c.ink;
        return (
          <Pressable
            key={`${top ?? ''} ${label}`}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={top ? `${top} ${label}` : label}
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [
              styles.bar,
              {
                minHeight: SHORTEST + index * STEP,
                backgroundColor: isSelected ? c.ink : (steps[index] ?? steps.at(-1)),
              },
              pressed && styles.pressed,
            ]}
          >
            {top ? <Text style={[textStyles.caption, { color }]}>{top}</Text> : null}
            <Text style={[textStyles.rowTitle, { color }]}>{label}</Text>
            {isSelected ? (
              <View style={styles.tick}>
                <Icon name="check" size={22} color={c.onInk} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderBottomWidth: 3 },
  bar: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 14,
    borderTopLeftRadius: radius.control,
    borderTopRightRadius: radius.control,
  },
  tick: { marginTop: 'auto', alignSelf: 'flex-end' },
  pressed: { opacity: 0.75 },
});
