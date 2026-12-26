import { StyleSheet, Text, View } from 'react-native';
import { FieldError } from '@/features/estate/post/fields';
import { Chip } from '@/features/ui/Chip';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ChipGroupProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  /** What is chosen: one at most for `radio`. */
  values: readonly string[];
  onToggle: (value: T) => void;
  /** `radio`: pick one. `checkbox`: pick several. */
  role: 'radio' | 'checkbox';
  /** Under the chips, in small print. */
  hint?: string;
  error?: string;
}

/** One question of the requirement form, its answers as chips. */
export function ChipGroup<T extends string>({ legend, options, values, onToggle, role, hint, error }: ChipGroupProps<T>) {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.rowTitle, styles.legend, { color: c.ink }]} accessibilityRole="header">
        {legend}
      </Text>
      <View style={styles.wrap} accessibilityRole={role === 'radio' ? 'radiogroup' : undefined} accessibilityLabel={legend}>
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            isSelected={values.includes(option.value)}
            onPress={() => onToggle(option.value)}
            role={role}
            accessibilityLabel={`${legend}: ${option.label}`}
          />
        ))}
      </View>
      {hint ? <Text style={[textStyles.note, styles.error, { color: c.muted }]}>{hint}</Text> : null}
      {error ? (
        <View style={styles.error}>
          <FieldError message={error} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { marginTop: 8 },
});
