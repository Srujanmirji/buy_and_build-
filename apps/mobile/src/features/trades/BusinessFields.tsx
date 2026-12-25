import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Kind } from './catalogue';
import { ChoiceGrid, ChoiceTile } from './ChoiceTile';
import { tradeLabel } from './providerDisplay';
import { TradePicker } from './TradePicker';
import { TRADES } from './tradeList';

/** The drawn four; "Show all trades" opens every one. */
const FIRST: readonly Kind[] = TRADES.slice(0, 4).map((trade) => ({ slug: trade.code, label: trade.one }));

interface TradeChoiceProps {
  value: string;
  onChange: (slug: string) => void;
  isDisabled: boolean;
}

/** The trade, two to a row, with one picked from the full list beside the drawn four. A radio group. */
export function TradeChoice({ value, onChange, isDisabled }: TradeChoiceProps) {
  const [isPicking, setPicking] = useState(false);
  const isElsewhere = value !== '' && !FIRST.some((kind) => kind.slug === value);
  const shown = isElsewhere ? [...FIRST, { slug: value, label: tradeLabel(value) }] : FIRST;
  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Trade">
        <ChoiceGrid>
          {shown.map((kind) => (
            <ChoiceTile
              key={kind.slug}
              label={kind.label}
              isOn={kind.slug === value}
              onPress={() => onChange(kind.slug)}
              isDisabled={isDisabled}
            />
          ))}
        </ChoiceGrid>
      </View>
      <TextLink label="Show all trades" variant="low" onPress={() => setPicking(true)} isDisabled={isDisabled} />
      <TradePicker
        isVisible={isPicking}
        value={value}
        onClose={() => setPicking(false)}
        onUse={(slug) => {
          onChange(slug);
          setPicking(false);
        }}
      />
    </View>
  );
}

/** When editing: the trade cannot change, so it is only said. */
export function FixedTrade({ trade }: { trade: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.body, { color: c.ink }]}>
      {tradeLabel(trade)}. The trade cannot be changed.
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
});
