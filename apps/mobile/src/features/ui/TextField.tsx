import { useContext, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { InsideSheet } from '@/features/ui/insideSheet';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  /** Said under the field: "Suggested from your details." */
  hint?: string;
  /** "₹" before the value, "/month" or "sq ft" after it. */
  prefix?: string;
  suffix?: string;
  /** Outlines the field in danger. The caller shows the message under it. */
  hasError?: boolean;
}

/**
 * A labelled text field: the label is visible and is also what a screen
 * reader announces. Minimum height, so it grows with larger text. The thin
 * outline is ours: the drawn fill alone is 1.15:1 against the page.
 */
export function TextField({ label, value, onChangeText, hint, prefix, suffix, hasError = false, multiline, ...input }: TextFieldProps) {
  const c = useColors();
  const isInSheet = useContext(InsideSheet);
  const [isFocused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[textStyles.label, { color: c.ink }]}>{label}</Text>
      <View
        style={[
          styles.box,
          { backgroundColor: isInSheet ? c.page : c.surface, borderColor: c.muted },
          multiline && styles.multiline,
          hasError && [styles.error, { borderColor: c.danger }],
          isFocused && [styles.focused, { outlineColor: c.ink }],
        ]}
      >
        {prefix ? <Text style={[textStyles.body, { color: c.muted }]}>{prefix}</Text> : null}
        <TextInput
          {...input}
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          onFocus={(event) => {
            setFocused(true);
            input.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          cursorColor={c.ink}
          // A caller may say more than the visible label, e.g. which of several rooms the field is in; the unit is said too.
          accessibilityLabel={input.accessibilityLabel ?? (suffix ? `${label}, ${suffix}` : label)}
          accessibilityHint={hint}
          placeholderTextColor={c.muted}
          style={[textStyles.body, styles.input, { color: c.ink }]}
        />
        {suffix ? <Text style={[textStyles.body, { color: c.muted }]}>{suffix}</Text> : null}
      </View>
      {hint ? <Text style={[textStyles.caption, { color: c.muted }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  multiline: { alignItems: 'flex-start', paddingVertical: 4 },
  error: { borderWidth: 2 },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  input: { flex: 1, paddingVertical: 10 },
});
