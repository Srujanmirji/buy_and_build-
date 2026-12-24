import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';

export interface BusinessNameFieldProps {
  value: string;
  onChangeText: (next: string) => void;
  isDisabled?: boolean;
  onFocus?: () => void;
}

/** The first answer of List your business, typed at the size a title is read at. */
export function BusinessNameField({ value, onChangeText, isDisabled = false, onFocus }: BusinessNameFieldProps) {
  const c = useColors();
  const [isFocused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>Business name</Text>
      <View
        style={[
          styles.box,
          { backgroundColor: c.surface, borderColor: c.controlLine },
          isFocused && [styles.focused, { outlineColor: c.ink }],
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => setFocused(false)}
          editable={!isDisabled}
          cursorColor={c.ink}
          accessibilityLabel="Business name"
          style={[textStyles.title, styles.input, { color: c.ink }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: {
    minHeight: 76,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  input: { minHeight: 64, paddingTop: 8, paddingBottom: 8, marginBottom: 0, paddingHorizontal: 0 },
});
