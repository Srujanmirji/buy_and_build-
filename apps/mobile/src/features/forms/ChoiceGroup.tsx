import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * One choice out of a handful, as tappable rows.
 *
 * A phone has no `<select>` worth using, and these lists are short and closed
 * — four relationships, eight property types — so showing them all beats
 * hiding them behind a picker. Used by both listing forms.
 */
export interface Choice<T extends string> {
  id: T;
  label: string;
  hint?: string;
}

export function ChoiceGroup<T extends string>({
  label,
  choices,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  choices: readonly Choice<T>[];
  /** Empty means nothing chosen yet — for questions with no safe default. */
  value: T | '';
  onChange: (next: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      {choices.map((choice) => {
        const isChosen = choice.id === value;

        return (
          <Pressable
            key={choice.id}
            style={[styles.choice, isChosen && styles.chosen]}
            onPress={() => onChange(choice.id)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: isChosen, disabled }}
          >
            <Text style={styles.choiceLabel}>{choice.label}</Text>
            {choice.hint ? <Text style={styles.hint}>{choice.hint}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6, marginTop: 14 },
  label: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  choice: {
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    padding: 14,
    gap: 2,
  },
  chosen: { borderColor: colors.ink, borderWidth: 2 },
  choiceLabel: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  hint: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
});
