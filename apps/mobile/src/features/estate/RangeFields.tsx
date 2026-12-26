import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface RangeFieldsProps {
  /** Read before each field: "Area". */
  question: string;
  names: [string, string];
  /** What an unset end says: "No max". */
  unset: [string, string];
  stops: readonly string[];
  words: (stop: string) => string;
  low: string;
  high: string;
  onLow: (value: string) => void;
  onHigh: (value: string) => void;
}

/**
 * Two ends of a range. Each field opens its choices under the pair, in the page:
 * a second sheet over this full-screen one would not be worth its trouble. An
 * end that would cross the other is not offered.
 */
export function RangeFields({
  question,
  names,
  unset,
  stops,
  words,
  low,
  high,
  onLow,
  onHigh,
}: RangeFieldsProps) {
  const c = useColors();
  const [open, setOpen] = useState<0 | 1 | null>(null);
  const values = [low, high];
  const choices =
    open === null
      ? []
      : [
          '',
          ...stops.filter((stop) => {
            const other = values[1 - open];
            return (
              !other || (open === 0 ? Number(stop) <= Number(other) : Number(stop) >= Number(other))
            );
          }),
        ];
  const choiceWords = (stop: string, end: 0 | 1) => (stop ? words(stop) : unset[end]);

  return (
    <View style={styles.range}>
      <View style={styles.fields}>
        {([0, 1] as const).map((end) => (
          <Pressable
            key={end}
            onPress={() => setOpen(open === end ? null : end)}
            accessibilityRole="button"
            accessibilityLabel={`${question}, ${names[end]}: ${choiceWords(values[end] ?? '', end)}`}
            accessibilityState={{ expanded: open === end }}
            style={({ pressed }) => [
              styles.field,
              { backgroundColor: c.page, borderColor: open === end ? c.accent : c.controlLine },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.fieldWords}>
              <Text style={[textStyles.caption, { color: c.muted }]}>{names[end]}</Text>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>
                {choiceWords(values[end] ?? '', end)}
              </Text>
            </View>
            <Icon name="chevronDown" size={18} color={c.ink} />
          </Pressable>
        ))}
      </View>
      {open === null ? null : (
        <View
          style={styles.chips}
          accessibilityRole="radiogroup"
          accessibilityLabel={`${question}, ${names[open]}`}
        >
          {choices.map((stop) => (
            <Chip
              key={stop || 'any'}
              role="radio"
              label={choiceWords(stop, open)}
              isSelected={values[open] === stop}
              onPress={() => {
                (open === 0 ? onLow : onHigh)(stop);
                setOpen(null);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  range: { gap: 10 },
  fields: { flexDirection: 'row', gap: 8 },
  field: {
    flex: 1,
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  fieldWords: { flex: 1 },
  pressed: { opacity: 0.75 },
});
