import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { TRADES, findTrade } from './tradeList';

/** The drawn four; "Show all trades" opens the rest. */
const FIRST = 4;

interface TradeChoiceProps {
  value: string;
  onChange: (trade: (typeof TRADES)[number]['code']) => void;
  isDisabled: boolean;
}

/** The trade, two to a row. One of them: a radio group. */
export function TradeChoice({ value, onChange, isDisabled }: TradeChoiceProps) {
  const c = useColors();
  const [showsAll, setShowsAll] = useState(false);
  return (
    <View>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Trade">
        {(showsAll ? TRADES : TRADES.slice(0, FIRST)).map((trade) => {
          const isOn = trade.code === value;
          return (
            <Pressable
              key={trade.code}
              onPress={() => onChange(trade.code)}
              disabled={isDisabled}
              accessibilityRole="radio"
              accessibilityLabel={trade.one}
              accessibilityState={{ checked: isOn, disabled: isDisabled }}
              style={({ pressed }) => [
                styles.choice,
                {
                  backgroundColor: isOn ? c.ink : c.page,
                  borderColor: isOn ? c.ink : c.controlLine,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[textStyles.labelSmall, styles.centre, { color: isOn ? c.onInk : c.ink }]}
              >
                {trade.one}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {showsAll ? null : (
        <TextLink label="Show all trades" variant="low" onPress={() => setShowsAll(true)} />
      )}
    </View>
  );
}

/** When editing: the trade cannot change, so it is only said. */
export function FixedTrade({ trade }: { trade: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.body, { color: c.ink }]}>
      {findTrade(trade)?.one ?? trade}. The trade cannot be changed.
    </Text>
  );
}

interface CountFieldProps {
  label: string;
  value: string;
  onChangeText: (digits: string) => void;
  maxLength: number;
  isDisabled: boolean;
  onFocus?: () => void;
}

/** A large white box for a count, on the experience panel. */
export function CountField({ label, value, onChangeText, maxLength, isDisabled, onFocus }: CountFieldProps) {
  const c = useColors();
  const [isFocused, setFocused] = useState(false);
  return (
    <View style={styles.count}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <View
        style={[
          styles.box,
          { backgroundColor: c.page, borderColor: c.ink },
          isFocused && [styles.focused, { outlineColor: c.ink }],
        ]}
      >
        <TextInput
          value={value}
          onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, maxLength))}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => setFocused(false)}
          editable={!isDisabled}
          inputMode="numeric"
          maxLength={maxLength}
          cursorColor={c.ink}
          accessibilityLabel={`${label}, optional`}
          style={[textStyles.pageTitle, styles.input, { color: c.ink }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexGrow: 1,
    flexBasis: '47%',
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  centre: { textAlign: 'center' },
  count: { gap: 8, justifyContent: 'flex-end' },
  box: {
    minHeight: 76,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  input: { minHeight: 72, paddingVertical: 0, paddingHorizontal: 0 },
  pressed: { transform: [{ scale: 0.97 }] },
});
