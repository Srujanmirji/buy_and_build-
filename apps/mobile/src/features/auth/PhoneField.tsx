import { StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileDigits } from '@buybuild/utils/formatters';
import { groupMobile } from '@/features/auth/signIn';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Past this, ten digits no longer fit beside +91 on a 360 wide phone. */
const DIGIT_MAX_SCALE = 1.6;

export interface PhoneFieldProps {
  phone: string;
  onChange: (digits: string) => void;
  onSubmit: () => void;
  isEditable: boolean;
  isAutoFocused: boolean;
  label?: string;
}

/** The mobile number field of sign-in: +91 and ten digits. */
export function PhoneField({
  phone,
  onChange,
  onSubmit,
  isEditable,
  isAutoFocused,
  label = 'Mobile number',
}: PhoneFieldProps) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <View style={[styles.box, { borderColor: c.controlLine }]}>
        <Text
          style={[textStyles.label, { color: c.ink }]}
          maxFontSizeMultiplier={DIGIT_MAX_SCALE}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          +91
        </Text>
        <TextInput
          style={[textStyles.input, styles.input, { color: c.ink }]}
          maxFontSizeMultiplier={DIGIT_MAX_SCALE}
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
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  // Android clips digits to a set line height, and the whole box is the target.
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 51,
    paddingTop: 0,
    paddingBottom: 0,
    marginBottom: 0,
    paddingHorizontal: 0,
    lineHeight: undefined,
    // A paragraph of its own on iPhone: see NumberField.
    textAlign: 'left',
  },
});
