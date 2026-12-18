import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { MAX_TAG_LENGTH, tagView, withTickedTags, withTypedTag } from '@buybuild/utils/listing-form/post-branches';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { CheckGroup, Field } from '../../fields';

interface TagPickerProps {
  legend: string;
  /** The label of the field that adds a tag of the poster's own; say what it belongs to. */
  addLabel: string;
  suggestions: readonly string[];
  values: string[];
  onChange: (values: string[]) => void;
  /** Shown on the field that adds a tag of the poster's own. */
  error?: string;
}

/**
 * Suggestions to tick, and a field for anything else (the website's
 * TagPicker). A tag of the poster's own shows as a chip that removes it;
 * each tag counts once whatever its case.
 */
export function TagPicker({ legend, addLabel, suggestions, values, onChange, error }: TagPickerProps) {
  const c = useColors();
  const [typed, setTyped] = useState('');
  const { shown, custom, isFull, limit } = tagView(values, suggestions);
  const options = suggestions.map((tag) => ({ value: tag, label: tag }));
  const ticked = shown.filter((tag) => suggestions.includes(tag));

  const add = () => {
    if (isFull || typed.trim() === '') return;
    onChange(withTypedTag(values, suggestions, typed));
    setTyped('');
  };
  const remove = (tag: string) => {
    onChange(shown.filter((value) => value !== tag));
    // The chip is gone with the focus on it; say what happened.
    AccessibilityInfo.announceForAccessibility(`${tag} removed`);
  };

  return (
    <>
      <CheckGroup
        legend={legend}
        options={options}
        values={ticked}
        // As on the website: a tick is added at the end (so at the limit it is the one dropped), an untick leaves the order.
        onChange={(next) => onChange(withTickedTags(values, suggestions, next))}
        hint={limit}
      />
      {custom.length > 0 ? (
        <View style={styles.chips}>
          {custom.map((tag) => (
            <Pressable
              key={tag}
              onPress={() => remove(tag)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${tag}`}
              style={({ pressed }) => [styles.chip, { borderColor: c.border, backgroundColor: c.surfaceDim }, pressed && styles.pressed]}
            >
              <Text style={[textStyles.subheadline, { color: c.ink }]}>{tag} ×</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Field
        label={addLabel}
        value={typed}
        maxLength={MAX_TAG_LENGTH}
        onChangeText={setTyped}
        // Return adds the tag, as Enter does on the website.
        returnKeyType="done"
        onSubmitEditing={add}
        hint={limit}
        error={error}
        isOptional
      />
      <Button label="Add" variant="secondary" onPress={add} disabled={typed.trim() === ''} accessibilityHint={`Adds it to ${legend}`} />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: minTouch,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
