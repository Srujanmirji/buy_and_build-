import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ChoiceRowProps {
  kind: 'radio' | 'checkbox';
  label: string;
  detail?: string;
  isOn: boolean;
  onPress: () => void;
  isDisabled?: boolean;
  accessibilityLabel?: string;
}

/** What `RadioRow` and `CheckboxRow` share (SPEC 4.10). Screens use those two, not this. */
export function ChoiceRow({ kind, label, detail, isOn, onPress, isDisabled = false, accessibilityLabel }: ChoiceRowProps) {
  const c = useColors();

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole={kind}
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}, ${detail}` : label)}
      accessibilityState={{ checked: isOn, disabled: isDisabled }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.words}>
        <Text style={[textStyles.body, { color: isDisabled ? c.muted : c.ink }]}>{label}</Text>
        {detail ? <Text style={[textStyles.captionRow, { color: c.muted }]}>{detail}</Text> : null}
      </View>
      <View
        style={[
          styles.mark,
          kind === 'checkbox' && styles.square,
          { borderColor: isOn ? c.ink : c.muted, backgroundColor: isOn ? c.ink : undefined },
        ]}
      >
        {isOn ? <Icon name="check" size={18} color={c.onInk} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 16 },
  words: { flex: 1 },
  mark: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  square: { borderRadius: radius.checkbox },
  pressed: { opacity: 0.75 },
});
