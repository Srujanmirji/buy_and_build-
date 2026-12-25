import { StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { mobileDigits } from '@buybuild/utils/formatters';
import { groupMobile } from '@/features/auth/signIn';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The digits are already 28: past this, ten of them no longer fit beside +91 on a 360 wide phone. */
const DIGIT_MAX_SCALE = 1.2;
/** Narrower than this, ten digits only fit with less space around them and at their own size. */
const NARROW = 360;

export interface PhoneFieldProps {
  phone: string;
  onChange: (digits: string) => void;
  onSubmit: () => void;
  isEditable: boolean;
  isAutoFocused: boolean;
  label?: string;
}

/** The large mobile number field of sign-in: +91 and ten digits. */
export function PhoneField({
  phone,
  onChange,
  onSubmit,
  isEditable,
  isAutoFocused,
  label = 'Mobile number',
}: PhoneFieldProps) {
  const c = useColors();
  const isNarrow = useWindowDimensions().width < NARROW;
  const maxScale = isNarrow ? 1 : DIGIT_MAX_SCALE;
  return (
    <View style={styles.field}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <View style={[styles.box, isNarrow && styles.narrow, { borderColor: c.ink }]}>
        <Text
          style={[textStyles.title, { color: c.muted }]}
          maxFontSizeMultiplier={maxScale}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          +91
        </Text>
        <TextInput
          style={[textStyles.title, styles.input, { color: c.ink }]}
          maxFontSizeMultiplier={maxScale}
          value={groupMobile(phone)}
          onChangeText={(text) => onChange(mobileDigits(text))}
          onSubmitEditing={onSubmit}
          placeholder="00000 00000"
          placeholderTextColor={c.muted}
          cursorColor={c.ink}
          selectionColor={c.muted}
          keyboardType="number-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
          editable={isEditable}
          accessibilityLabel={`${label}, India, plus 91`}
          autoFocus={isAutoFocused}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  narrow: { gap: 8, paddingHorizontal: 12 },
  // Android clips tall digits to a set line height, and the whole box is the target.
  input: {
    flex: 1,
    minHeight: 69,
    paddingTop: 0,
    paddingBottom: 0,
    marginBottom: 0,
    paddingHorizontal: 0,
    lineHeight: undefined,
    // A paragraph of its own on iPhone: see NumberField.
    textAlign: 'left',
  },
});
