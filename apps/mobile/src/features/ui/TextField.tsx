import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  /** Said under the field: "Suggested from your details." */
  hint?: string;
  /** "₹" before the value, "/month" or "sq ft" after it. */
  prefix?: string;
  suffix?: string;
}

/**
 * A labelled text field: the label is visible and is also what a screen
 * reader announces. Minimum height, so it grows with larger text.
 */
export function TextField({ label, value, onChangeText, hint, prefix, suffix, multiline, ...input }: TextFieldProps) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <Text style={[textStyles.headline, { color: c.ink }]}>{label}</Text>
      <View style={[styles.box, { backgroundColor: c.surfaceDim }, multiline && styles.multiline]}>
        {prefix ? <Text style={[textStyles.body, { color: c.muted }]}>{prefix}</Text> : null}
        <TextInput
          {...input}
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          // A caller may say more than the visible label, e.g. which of several rooms the field is in; the unit is said too.
          accessibilityLabel={input.accessibilityLabel ?? (suffix ? `${label}, ${suffix}` : label)}
          accessibilityHint={hint}
          placeholderTextColor={c.placeholder}
          style={[textStyles.body, styles.input, { color: c.ink }]}
        />
        {suffix ? <Text style={[textStyles.body, { color: c.muted }]}>{suffix}</Text> : null}
      </View>
      {hint ? <Text style={[textStyles.footnote, { color: c.muted }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  multiline: { alignItems: 'flex-start', paddingVertical: 4 },
  input: { flex: 1, paddingVertical: 10 },
});
