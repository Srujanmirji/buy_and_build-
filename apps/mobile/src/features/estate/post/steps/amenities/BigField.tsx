import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError } from '../../fields';

interface BigFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  keyboardType: KeyboardTypeOptions;
  icon?: IconName;
  suffix?: string;
  placeholder?: string;
  error?: string;
}

/** A short answer drawn large: a PG's gate time, its notice and lock-in. */
export function BigField({ label, value, onChangeText, keyboardType, icon, suffix, placeholder, error }: BigFieldProps) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <View style={[styles.box, { backgroundColor: error ? c.page : c.surface, borderColor: error ? c.danger : c.controlLine }]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          cursorColor={c.ink}
          accessibilityLabel={suffix ? `${label}, ${suffix}` : label}
          maxFontSizeMultiplier={displayMaxScale}
          style={[textStyles.pageTitle, styles.input, { color: c.ink }]}
        />
        {suffix ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{suffix}</Text> : null}
        {icon ? <Icon name={icon} size={26} color={c.ink} /> : null}
      </View>
      <FieldError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderWidth: 1.5, borderRadius: radius.control, borderCurve: 'continuous' },
  // Its own width rather than the text's, or a long placeholder pushes the unit off the box.
  // The title style's line height and clipping room are for text, not an input: they push the digits off centre.
  input: { flex: 1, minWidth: 0, lineHeight: undefined, textAlign: 'left', includeFontPadding: false, paddingVertical: 0, paddingHorizontal: 0, paddingBottom: 0, marginBottom: 0 },
});
