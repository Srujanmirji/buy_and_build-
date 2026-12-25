import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_TAG_LENGTH, tagView, withTickedTags, withTypedTag } from '@buybuild/utils/listing-form/post-branches';
import { Chip } from '@/features/ui/Chip';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError, Note } from '../../fields';
import { Block } from '../../parts';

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
 * TagPicker). A tag of the poster's own is a ticked chip that unticking
 * removes; each tag counts once whatever its case.
 */
export function TagPicker({ legend, addLabel, suggestions, values, onChange, error }: TagPickerProps) {
  const c = useColors();
  const [typed, setTyped] = useState('');
  const { shown, custom, isFull, limit } = tagView(values, suggestions);
  const ticked = shown.filter((tag) => suggestions.includes(tag));
  const canAdd = typed.trim() !== '';

  const add = () => {
    if (isFull || !canAdd) return;
    onChange(withTypedTag(values, suggestions, typed));
    setTyped('');
  };
  const toggle = (tag: string) => {
    if (suggestions.includes(tag)) {
      // As on the website: a tick is added at the end (so at the limit it is the one dropped), an untick leaves the order.
      const next = suggestions.filter((each) => (each === tag ? !ticked.includes(each) : ticked.includes(each)));
      onChange(withTickedTags(values, suggestions, next));
      return;
    }
    onChange(shown.filter((value) => value !== tag));
    // The chip is gone with the focus on it; say what happened.
    AccessibilityInfo.announceForAccessibility(`${tag} removed`);
  };

  return (
    <Block title={legend} isOptional>
      <View style={styles.chips}>
        {[...suggestions, ...custom].map((tag) => (
          <Chip key={tag} role="checkbox" label={tag} accessibilityLabel={`${legend}: ${tag}`} isSelected={shown.includes(tag)} onPress={() => toggle(tag)} />
        ))}
      </View>
      {limit ? <Note>{limit}</Note> : null}
      <View style={styles.field}>
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>{addLabel}</Text>
        <View style={[styles.box, { backgroundColor: c.surface, borderColor: error ? c.danger : c.controlLine }]}>
          <TextInput
            value={typed}
            onChangeText={setTyped}
            maxLength={MAX_TAG_LENGTH}
            // Return adds the tag, as Enter does on the website.
            returnKeyType="done"
            onSubmitEditing={add}
            cursorColor={c.ink}
            accessibilityLabel={addLabel}
            style={[textStyles.body, styles.input, { color: c.ink }]}
          />
          <Pressable
            onPress={add}
            disabled={!canAdd}
            accessibilityRole="button"
            accessibilityLabel="Add"
            accessibilityHint={`Adds it to ${legend}`}
            accessibilityState={{ disabled: !canAdd }}
            style={({ pressed }) => [styles.add, { backgroundColor: c.raised }, pressed && styles.pressed]}
          >
            <Text style={[textStyles.label, { color: canAdd ? c.ink : c.muted }]}>Add</Text>
          </Pressable>
        </View>
        <FieldError message={error} />
      </View>
    </Block>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { marginTop: 4, gap: 8 },
  box: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 8, borderWidth: 1.5, borderRadius: radius.control, borderCurve: 'continuous' },
  input: { flex: 1, minHeight: 53, paddingVertical: 0, paddingHorizontal: 0 },
  add: { minWidth: minTouch, minHeight: minTouch, paddingHorizontal: 12, borderRadius: radius.badge, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
