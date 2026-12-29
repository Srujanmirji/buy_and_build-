import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Field } from '@/features/estate/post/fields';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Kind } from './catalogue';
import { KindChips } from './KindChips';
import { tradeLabel } from './providerDisplay';
import { TradePicker } from './TradePicker';
import { TRADES } from './tradeList';

/** The twelve with a picture; "Show all trades" opens every one. */
const FIRST: readonly Kind[] = TRADES.map((trade) => ({ slug: trade.code, label: trade.one }));

interface TradeChoiceProps {
  value: string;
  onChange: (slug: string) => void;
  isDisabled: boolean;
}

/** The trade, as pills, with one picked from the full list beside the twelve. A radio group. */
export function TradeChoice({ value, onChange, isDisabled }: TradeChoiceProps) {
  const [isPicking, setPicking] = useState(false);
  const isElsewhere = value !== '' && !FIRST.some((kind) => kind.slug === value);
  const shown = isElsewhere ? [...FIRST, { slug: value, label: tradeLabel(value) }] : FIRST;
  const c = useColors();
  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Trade">
        <KindChips
          kinds={shown}
          role="radio"
          isOn={(slug) => slug === value}
          onPress={(slug) => {
            if (!isDisabled) onChange(slug);
          }}
        />
      </View>
      <Text style={[textStyles.note, styles.once, { color: c.muted }]}>
        Pick one. It cannot be changed later.
      </Text>
      <TextLink
        label="Show all trades"
        variant="low"
        onPress={() => setPicking(true)}
        isDisabled={isDisabled}
      />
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
  error?: string;
}

/** A count, in digits only. */
export function CountField({
  label,
  value,
  onChangeText,
  maxLength,
  isDisabled,
  onFocus,
  error,
}: CountFieldProps) {
  return (
    <Field
      error={error}
      label={label}
      value={value}
      onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, maxLength))}
      onFocus={onFocus}
      editable={!isDisabled}
      inputMode="numeric"
      maxLength={maxLength}
      accessibilityLabel={`${label}, optional`}
    />
  );
}

const styles = StyleSheet.create({ once: { marginTop: 8 } });
