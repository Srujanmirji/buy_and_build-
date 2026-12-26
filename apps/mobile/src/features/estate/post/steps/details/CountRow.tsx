import type { ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { Icon } from '@/features/ui/Icon';
import { displayMaxScale, minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError } from '../../fields';
import { NOT_COUNTED, countOf, countText } from '../../rowValues';

interface CountRowProps {
  label: string;
  detail?: string;
  /** As the draft holds it: digits, or empty when not answered. */
  value: string;
  onChange: (value: string) => void;
  max: number;
  /** The number can be typed as well as stepped to. */
  isTyped?: boolean;
  /** Where the number alone would not say it: bedrooms' "1 RK" and "9+". */
  shown?: string;
  /** An answer once given cannot be taken away. */
  isRequired?: boolean;
  error?: string;
}

/** "Bedrooms", then minus, 4, plus in a tinted pill. A dash until it is answered, never a nought. */
export function CountRow(count: CountRowProps) {
  const c = useColors();
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{count.label}</Text>
          {count.detail ? (
            <Text style={[textStyles.caption, { color: c.muted }]}>{count.detail}</Text>
          ) : null}
        </View>
        <View style={[styles.pill, { backgroundColor: c.tint }]}>
          <CountButton {...count} by={-1} />
          <CountValue {...count} />
          <CountButton {...count} by={1} />
        </View>
      </View>
      <FieldError message={count.error} />
    </View>
  );
}

function CountValue({
  label,
  value,
  onChange,
  max,
  isTyped = false,
  shown = value,
}: CountRowProps) {
  const c = useColors();
  if (isTyped) {
    return (
      <TextInput
        value={value}
        onChangeText={(text) => onChange(digits(text, String(max).length))}
        keyboardType="number-pad"
        placeholder="–"
        placeholderTextColor={c.muted}
        cursorColor={c.ink}
        accessibilityLabel={label}
        maxFontSizeMultiplier={displayMaxScale}
        style={[textStyles.rowTitle, styles.value, styles.typed, { color: c.ink }]}
      />
    );
  }
  return (
    <Text
      style={[textStyles.rowTitle, styles.value, { color: c.ink }]}
      numberOfLines={1}
      maxFontSizeMultiplier={displayMaxScale}
      accessibilityLabel={`${label}, ${value === '' ? 'Not answered' : shown}`}
    >
      {value === '' ? '–' : shown}
    </Text>
  );
}

/** Minus or plus. The new number is said, as the button's own words do not change. */
function CountButton({
  by,
  label,
  value,
  max,
  isRequired = false,
  onChange,
}: CountRowProps & { by: 1 | -1 }) {
  const c = useColors();
  const next = countOf(value) + by;
  // A typed number may be over the most: fewer still works, so it can be brought down.
  const isOn = (by < 0 || next <= max) && next >= (isRequired ? 0 : NOT_COUNTED);
  return (
    <Pressable
      onPress={() => {
        const after = countText(value, next);
        onChange(after);
        AccessibilityInfo.announceForAccessibility(`${label}, ${after || 'Not answered'}`);
      }}
      disabled={!isOn}
      accessibilityRole="button"
      accessibilityLabel={`${by > 0 ? 'More' : 'Fewer'} ${label.toLowerCase()}`}
      accessibilityState={{ disabled: !isOn }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name={by > 0 ? 'plus' : 'minus'} size={20} color={isOn ? c.ink : c.muted} />
    </Pressable>
  );
}

/** Counts under each other in a card. */
export function Counts({ children }: { children: ReactNode }) {
  return <View style={styles.counts}>{children}</View>;
}

const styles = StyleSheet.create({
  counts: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  value: { minWidth: 36, textAlign: 'center' },
  typed: { minHeight: minTouch, width: minTouch, padding: 0 },
  button: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
