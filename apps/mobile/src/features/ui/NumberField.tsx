import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
} from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { cleanNumber, fitNumberSize, groupIndian } from './numberText';

/** How much wider a digit is when they are set apart. */
const SPACED = 1.25;

export interface NumberFieldProps extends Pick<
  TextInputProps,
  | 'placeholder'
  | 'maxLength'
  | 'autoFocus'
  | 'onBlur'
  | 'onSubmitEditing'
  | 'returnKeyType'
  | 'autoComplete'
  | 'textContentType'
> {
  label: string;
  /** Digits only, "18500000": commas are drawn, never stored. */
  value: string;
  onChangeText: (digits: string) => void;
  /** `money`: ₹ and commas. `number`: commas, for an area. `code`: neither, for a pincode. */
  kind?: 'money' | 'number' | 'code';
  /** Digits set apart, as the pincode sheets draw them. */
  isSpaced?: boolean;
  /** Allows a part after the point: 1200.5 sq ft. */
  hasDecimals?: boolean;
  /** The unit at the right: small and grey. With `onPress` it is a navy button that opens the choice of units. */
  unit?: { label: string; onPress?: () => void };
  /** The number in words under the box: "₹1.85 Cr". */
  readable?: string;
  /** At the right of `readable`: "About ₹6,491 per sq ft". */
  readableNote?: string;
  /** Outlines the field in danger. The caller shows the message under it. */
  hasError?: boolean;
  /** More than the visible label, when several fields read the same. */
  accessibilityLabel?: string;
}

/**
 * The large number field for a price, an area or a pincode (SPEC 4.13). A long
 * amount is set smaller to fit.
 *
 * shortcut: commas are redrawn on every key, so an edit in the middle of a
 * number can move the cursor by a comma; hold the selection here if it annoys.
 */
export function NumberField({
  label,
  value,
  onChangeText,
  kind = 'money',
  isSpaced = false,
  hasDecimals = false,
  unit,
  readable,
  readableNote,
  hasError = false,
  accessibilityLabel = label,
  maxLength,
  onBlur,
  ...input
}: NumberFieldProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const [isFocused, setFocused] = useState(false);
  // The input's own width, known after the first layout; the design's until then.
  const [width, setWidth] = useState(332);

  const shown = kind === 'code' ? value : groupIndian(value);
  const isMoney = kind === 'money';
  const fontSize = fitNumberSize(
    `${isMoney ? '₹' : ''}${shown}`,
    isSpaced ? width / SPACED : width,
    fontScale,
  );
  // The spacing shrinks with the digits, or a long amount crowds together.
  const number = [
    textStyles.pageTitle,
    {
      fontSize,
      letterSpacing: fontSize * (isSpaced ? 0.12 : -0.04),
      lineHeight: undefined,
      includeFontPadding: false,
      paddingBottom: 0,
      marginBottom: 0,
      color: c.ink,
    },
  ];
  const change = (text: string) => {
    const next = cleanNumber(text, hasDecimals);
    // Checked on the digits: the input's own limit would count the commas too.
    if (maxLength === undefined || next.length <= maxLength) onChangeText(next);
  };

  return (
    <View style={styles.field}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <View
        style={[
          styles.box,
          { backgroundColor: c.surface, borderColor: c.controlLine },
          hasError && { backgroundColor: c.page, borderColor: c.danger },
          isFocused && [styles.focused, { outlineColor: c.ink }],
        ]}
      >
        <View style={styles.number} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {isMoney ? (
            <Text style={number} accessibilityElementsHidden importantForAccessibility="no">
              ₹
            </Text>
          ) : null}
          <TextInput
            {...input}
            value={shown}
            onChangeText={change}
            onFocus={() => setFocused(true)}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            inputMode={hasDecimals ? 'decimal' : 'numeric'}
            cursorColor={c.ink}
            selectionColor={c.muted}
            placeholderTextColor={c.muted}
            accessibilityLabel={[accessibilityLabel, isMoney ? 'in rupees' : unit?.label]
              .filter(Boolean)
              .join(', ')}
            accessibilityHint={[readable, readableNote].filter(Boolean).join(', ') || undefined}
            style={[number, styles.input]}
          />
        </View>
        {unit?.onPress ? (
          <Pressable
            onPress={unit.onPress}
            accessibilityRole="button"
            accessibilityLabel={`Unit, ${unit.label}`}
            accessibilityHint="Choose another unit"
            style={({ pressed }) => [styles.unit, pressed && styles.pressed]}
          >
            <Text style={[textStyles.label, { color: c.ink }]}>{unit.label}</Text>
            <Icon name="chevronDown" size={20} color={c.ink} />
          </Pressable>
        ) : unit ? (
          <Text style={[textStyles.bodySmall, { color: c.muted }]}>{unit.label}</Text>
        ) : null}
      </View>
      {readable ? (
        <View style={[styles.readable, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]}>{readable}</Text>
          {readableNote ? (
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{readableNote}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  number: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  // Fills the box, so a tap anywhere in it starts typing.
  // `textAlign` gives it a paragraph of its own: iPhone reuses fields, and with no line height set it keeps the last one's, which cut the placeholder in half.
  input: { flex: 1, minHeight: 72, paddingVertical: 0, paddingHorizontal: 0, textAlign: 'left' },
  unit: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 4 },
  readable: {
    marginTop: 4,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
});
