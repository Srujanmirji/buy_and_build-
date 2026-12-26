import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface SearchButtonProps {
  /** Opens a search screen: the pill is a button and nothing is typed in it. */
  onPress: () => void;
  placeholder: string;
  /** The words already searched for, drawn in place of the placeholder. */
  value?: string;
}

interface SearchInputProps extends Pick<
  TextInputProps,
  'autoFocus' | 'onBlur' | 'onFocus' | 'maxLength'
> {
  onPress?: undefined;
  placeholder: string;
  value: string;
  onChangeText: (words: string) => void;
  /** The keyboard's search key. */
  onSubmit?: (words: string) => void;
}

export type SearchPillProps = SearchButtonProps | SearchInputProps;

/** The search pill (SPEC 4.6): a button when given `onPress`, otherwise a field with a clear button. */
export function SearchPill(props: SearchPillProps) {
  return props.onPress ? <SearchButton {...props} /> : <SearchInput {...props} />;
}

function SearchButton({ onPress, placeholder, value }: SearchButtonProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `Search, ${value}` : placeholder}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: c.page, borderColor: c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="search" size={21} color={c.ink} />
      <Text style={[textStyles.input, styles.words, { color: value ? c.ink : c.muted }]}>
        {value || placeholder}
      </Text>
    </Pressable>
  );
}

function SearchInput({
  placeholder,
  value,
  onChangeText,
  onSubmit,
  onFocus,
  onBlur,
  ...input
}: SearchInputProps) {
  const c = useColors();
  const [isFocused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: c.page, borderColor: c.controlLine },
        value !== '' && styles.withClear,
        isFocused && [styles.focused, { outlineColor: c.ink }],
      ]}
    >
      <Icon name="search" size={21} color={c.ink} />
      <TextInput
        {...input}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={() => onSubmit?.(value.trim())}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        // Android wraps a long hint inside the one-line box and cuts it in half. Typed words grow freely.
        maxFontSizeMultiplier={value === '' ? 1.4 : undefined}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        returnKeyType="search"
        autoCorrect={false}
        cursorColor={c.ink}
        accessibilityLabel={placeholder}
        style={[textStyles.input, styles.input, { color: c.ink }]}
      />
      {value !== '' ? (
        <RoundIconButton
          icon="close"
          label="Clear search"
          onPress={() => onChangeText('')}
          variant="plain"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    // The shadow is not drawn below Android 9, so the edge is a line as well.
    borderWidth: 1,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    boxShadow: shadows.search,
  },
  withClear: { paddingRight: 4 },
  words: { flex: 1, paddingVertical: 12 },
  input: { flex: 1, minWidth: 0, minHeight: 54, paddingVertical: 0, paddingHorizontal: 0 },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  pressed: { transform: [{ scale: 0.97 }] },
});
