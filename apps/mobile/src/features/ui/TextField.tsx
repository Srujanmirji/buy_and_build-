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
  /** For a `multiline` field drawn taller than one line. It still grows with its text. */
  multilineHeight?: number;
  /** Outlines the field in danger. The caller shows the message under it. */
  hasError?: boolean;
}

/**
 * A labelled text field: the label is visible and is also what a screen
 * reader announces. Minimum height, so it grows with larger text.
 */
export function TextField({ label, value, onChangeText, hint, prefix, suffix, hasError = false, multiline, multilineHeight, ...input }: TextFieldProps) {
  const c = useColors();
  const isInSheet = useContext(InsideSheet);
  const [isFocused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[textStyles.label, { color: c.ink }]}>{label}</Text>
      <View
        style={[
          styles.box,
          { backgroundColor: isInSheet ? c.page : c.surface },
          multiline && styles.multiline,
          multilineHeight !== undefined && [styles.tall, { minHeight: multilineHeight }],
          hasError && [styles.error, { outlineColor: c.danger }],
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
          style={[textStyles.body, styles.input, !multiline && styles.oneLine, { color: c.ink }, multilineHeight !== undefined && [styles.tallInput, { minHeight: multilineHeight - 12 }]]}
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
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  multiline: { alignItems: 'flex-start', paddingVertical: 4 },
  tall: { paddingVertical: 6 },
  // An outline takes no room, so the field does not jump when the message appears.
  error: { outlineWidth: 2 },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  input: { flex: 1, paddingVertical: 10, paddingHorizontal: 0 },
  // Fills the box, so a tap anywhere in it starts typing and the keyboard never cuts the box off.
  oneLine: { minHeight: 56 },
  tallInput: { textAlignVertical: 'top' },
});
