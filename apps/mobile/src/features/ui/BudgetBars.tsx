import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { fonts, radius, scale, textStyles, type Palette } from '@/lib/theme';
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
  /** The first bar's height, and how much taller each next one is. Home's by default. */
  shortest?: number;
  step?: number;
  /** Space at each bar's sides. Home, Discover and Filters are drawn with 10. */
  sides?: number;
}

/** The most a bar's words grow. "₹50k" then stays whole in a quarter of the page. */
const MAX_LABEL_SCALE = 1.6;

/** The section's tint deepening to its colour. Only Properties is drawn, and has steps between. */
function fills(c: Palette, tone: SectionTone): string[] {
  const { fill, pale } = toneColors(tone);
  return tone === 'properties'
    ? [pale, c.propertiesStep1, c.propertiesStep2, fill]
    : [pale, pale, fill, fill];
}

/** Price ranges as bars that grow with the price, standing on a navy line. */
export function BudgetBars({ bars, tone = 'properties', shortest = 92, step = 34, sides = 8 }: BudgetBarsProps) {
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
                minHeight: shortest + index * step,
                // "₹2.5 Cr" stays on one line on a narrow phone.
                paddingHorizontal: scale < 1 ? 8 : sides,
                backgroundColor: isSelected ? c.ink : (steps[index] ?? steps.at(-1)),
              },
              pressed && styles.pressed,
            ]}
          >
            {top ? <Text style={[textStyles.caption, { color }]} maxFontSizeMultiplier={MAX_LABEL_SCALE}>{top}</Text> : null}
            <Text style={[textStyles.rowTitle, styles.amount, { color }]} maxFontSizeMultiplier={MAX_LABEL_SCALE}>{label}</Text>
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
    paddingVertical: 14,
    borderTopLeftRadius: radius.control,
    borderTopRightRadius: radius.control,
  },
  amount: { fontFamily: fonts.headingBlack, letterSpacing: -0.32 },
  tick: { marginTop: 'auto', alignSelf: 'flex-end' },
  pressed: { opacity: 0.75 },
});
