import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { toneColors, type SectionTone } from '@/features/ui/tone';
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
  /** The tint of a chosen row. */
  tone?: SectionTone;
}

/** What `RadioRow` and `CheckboxRow` share (SPEC 4.10). Screens use those two, not this. */
export function ChoiceRow({ kind, label, detail, isOn, onPress, isDisabled = false, accessibilityLabel, tone = 'properties' }: ChoiceRowProps) {
  const c = useColors();

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole={kind}
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}, ${detail}` : label)}
      accessibilityState={{ checked: isOn, disabled: isDisabled }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: isOn ? toneColors(tone).pale : c.page, borderColor: isOn ? c.ink : c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.words}>
        <Text style={[textStyles.label, { color: isDisabled ? c.muted : c.ink }]}>{label}</Text>
        {detail ? <Text style={[textStyles.caption, { color: c.muted }]}>{detail}</Text> : null}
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
  row: {
    minHeight: 56,
    // Half the gap between rows, so a list needs none of its own.
    marginVertical: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  words: { flex: 1 },
  mark: {
    width: 26,
    height: 26,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  square: { borderRadius: radius.checkbox },
  pressed: { opacity: 0.75 },
});
