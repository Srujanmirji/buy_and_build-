import { StyleSheet, Text, View } from 'react-native';
import { Stepper } from '@/features/ui/Stepper';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError } from '../../fields';
import { NOT_COUNTED, countOf, countText } from '../../rowValues';

interface CountRowProps {
  label: string;
  /** As the draft holds it: digits, or empty when not answered. */
  value: string;
  onChange: (value: string) => void;
  max: number;
  /** Where the number alone would not say it: bedrooms' "1 RK" and "9+". */
  shown?: string;
  /** An answer once given cannot be taken away. */
  isRequired?: boolean;
  error?: string;
}

/** "Bathrooms", minus, 4, plus. No answer yet is a dash, never a nought. */
export function CountRow({ label, value, onChange, max, shown = value, isRequired = false, error }: CountRowProps) {
  const c = useColors();
  return (
    <View>
      <View style={styles.row}>
        <Text style={[textStyles.body, styles.label, { color: c.ink }]}>{label}</Text>
        <Stepper
          label={label}
          value={countOf(value)}
          min={isRequired ? 0 : NOT_COUNTED}
          max={max}
          onChange={(next) => onChange(countText(value, next))}
          valueText={value === '' ? { shown: '–', spoken: 'Not answered' } : { shown, spoken: shown }}
        />
      </View>
      <FieldError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  label: { flexShrink: 1 },
});
