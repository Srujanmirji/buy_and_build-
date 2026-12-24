import type { ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from 'react-native';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { Icon } from '@/features/ui/Icon';
import { displayMaxScale, minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError } from '../../fields';
import { NOT_COUNTED, countOf, countText } from '../../rowValues';

export interface CountProps {
  label: string;
  /** More than the visible words where several counts read the same: "Room 2: Beds free". */
  spokenLabel?: string;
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

/** The number itself: a dash until it is answered, never a nought. */
export function CountValue({ label, spokenLabel = label, value, onChange, max, isTyped = false, shown = value, style }: CountProps & { style: StyleProp<TextStyle> }) {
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
        accessibilityLabel={spokenLabel}
        maxFontSizeMultiplier={displayMaxScale}
        style={[style, styles.typed]}
      />
    );
  }
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={displayMaxScale} accessibilityLabel={`${spokenLabel}, ${value === '' ? 'Not answered' : shown}`}>
      {value === '' ? '–' : shown}
    </Text>
  );
}

/** Minus or plus. The new number is said, as the button's own words do not change. */
export function CountButton({ by, fill, ...count }: CountProps & { by: 1 | -1; fill: string }) {
  const c = useColors();
  const { label, spokenLabel = label, value, max, isRequired = false, onChange } = count;
  const next = countOf(value) + by;
  // A typed number may be over the most: fewer still works, so it can be brought down.
  const isOn = (by < 0 || next <= max) && next >= (isRequired ? 0 : NOT_COUNTED);
  return (
    <Pressable
      onPress={() => {
        const after = countText(value, next);
        onChange(after);
        AccessibilityInfo.announceForAccessibility(`${spokenLabel}, ${after || 'Not answered'}`);
      }}
      disabled={!isOn}
      accessibilityRole="button"
      accessibilityLabel={`${by > 0 ? 'More' : 'Fewer'} ${spokenLabel.toLowerCase()}`}
      accessibilityState={{ disabled: !isOn }}
      style={({ pressed }) => [styles.button, { backgroundColor: fill }, pressed && styles.pressed]}
    >
      <Icon name={by > 0 ? 'plus' : 'minus'} size={24} color={isOn ? c.ink : c.muted} />
    </Pressable>
  );
}

/** A big number on the blue tint with its name, minus and plus under it. */
export function CountTile({ isThird = false, ...count }: CountProps & { isThird?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.tile, isThird && styles.third, { backgroundColor: c.propertiesPale }]}>
      <CountValue {...count} style={[textStyles.display, styles.number, { color: c.ink }]} />
      <Text style={[textStyles.bodySmall, styles.label, { color: c.ink }]}>{count.label}</Text>
      <View style={[styles.buttons, isThird && styles.spread]}>
        <CountButton {...count} by={-1} fill={c.page} />
        <CountButton {...count} by={1} fill={c.page} />
      </View>
      <FieldError message={count.error} />
    </View>
  );
}

/** Two or three tiles side by side. */
export function TileRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, paddingTop: 12, paddingHorizontal: 8, paddingBottom: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  // Three across leave no room for padding: the buttons keep their 48 on a 360 wide phone.
  third: { paddingHorizontal: 2 },
  number: { textAlign: 'center' },
  typed: { minHeight: minTouch, padding: 0 },
  label: { marginBottom: 10, textAlign: 'center' },
  // On a phone too narrow for both buttons they stack rather than shrink.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 4 },
  spread: { justifyContent: 'space-evenly' },
  button: { width: minTouch, height: minTouch, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
